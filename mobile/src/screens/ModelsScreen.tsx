import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatBytes, MODEL_PACKS } from '../config/modelManifest';
import {
  getAppSetting,
  listModelDownloadRecords,
  setAppSetting,
} from '../db/repository';
import {
  detectDeviceCapabilities,
  type DeviceCapabilityProfile,
} from '../services/deviceTier';
import {
  inferenceEngine,
  isNativeLlamaRnAvailable,
} from '../services/inferenceAdapter';
import {
  checkCurrentNetworkGate,
  getFreeStorageBytes,
  modelDownloader,
} from '../services/modelDownloader';
import type { ModelDownloadRecord, ModelPackSpec } from '../types/domain';

export function ModelsScreen() {
  const [deviceProfile] = useState<DeviceCapabilityProfile>(() =>
    detectDeviceCapabilities()
  );
  const [wifiOnly, setWifiOnly] = useState(true);
  const [isWifiConnected, setIsWifiConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [freeBytes, setFreeBytes] = useState<number | null>(null);
  const [recordsByPack, setRecordsByPack] = useState<
    Record<string, ModelDownloadRecord>
  >({});
  const [verifyPctByPack, setVerifyPctByPack] = useState<Record<string, number>>({});
  const [loadingPackId, setLoadingPackId] = useState<string | null>(null);

  // Optional LAN Ollama dev bridge for testing inside Expo Go
  const [lanEnabled, setLanEnabled] = useState(
    inferenceEngine.lanBridgeConfig.enabled
  );
  const [lanUrl, setLanUrl] = useState(inferenceEngine.lanBridgeConfig.hostUrl);
  const [lanModel, setLanModel] = useState(
    inferenceEngine.lanBridgeConfig.modelTag
  );

  const nativeAvailable = isNativeLlamaRnAvailable();
  const metrics = inferenceEngine.getMetrics();

  const refreshState = useCallback(async () => {
    const [savedWifiOnly, netGate, freeDisk, dlRows, savedLanUrl, savedLanModel, savedLanOn] =
      await Promise.all([
        getAppSetting('wifi_only_downloads'),
        checkCurrentNetworkGate(false),
        getFreeStorageBytes(),
        listModelDownloadRecords(),
        getAppSetting('lan_ollama_url'),
        getAppSetting('lan_ollama_model'),
        getAppSetting('lan_ollama_enabled'),
      ]);

    if (savedWifiOnly !== null) {
      setWifiOnly(savedWifiOnly !== 'false');
    }
    setIsWifiConnected(netGate.isWifi);
    setIsOnline(netGate.isConnected);
    setFreeBytes(freeDisk);

    const map: Record<string, ModelDownloadRecord> = {};
    for (const r of dlRows) {
      map[r.pack_id] = r;
    }
    setRecordsByPack(map);

    if (savedLanUrl) setLanUrl(savedLanUrl);
    if (savedLanModel) setLanModel(savedLanModel);
    if (savedLanOn !== null) {
      const on = savedLanOn === 'true';
      setLanEnabled(on);
      inferenceEngine.configureLanBridge({
        enabled: on,
        hostUrl: savedLanUrl ?? lanUrl,
        modelTag: savedLanModel ?? lanModel,
      });
    }
  }, [lanModel, lanUrl]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  async function toggleWifiOnly(next: boolean) {
    setWifiOnly(next);
    await setAppSetting('wifi_only_downloads', String(next));
  }

  async function handleStartOrResume(pack: ModelPackSpec) {
    try {
      const finalRec = await modelDownloader.startOrResume(pack, {
        wifiOnly,
        onProgress: (rec) => {
          setRecordsByPack((prev) => ({ ...prev, [pack.id]: rec }));
        },
        onVerifyProgress: (hashed, total) => {
          const pct = total > 0 ? Math.round((hashed * 100) / total) : 100;
          setVerifyPctByPack((prev) => ({ ...prev, [pack.id]: pct }));
        },
      });
      setRecordsByPack((prev) => ({ ...prev, [pack.id]: finalRec }));
      setFreeBytes(await getFreeStorageBytes());

      if (finalRec.status === 'ready') {
        Alert.alert(
          'SHA-256 Checksum Verified ✓',
          `${pack.displayName} passed exact byte-size and SHA-256 verification (${finalRec.verified_sha256?.slice(0, 16)}...).`
        );
      } else if (finalRec.status === 'corrupt') {
        Alert.alert(
          'Corrupt Download Quarantined',
          finalRec.last_error ?? 'Checksum mismatch; file was deleted safely.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Download Blocked or Interrupted', msg);
      await refreshState();
    }
  }

  async function handlePause(pack: ModelPackSpec) {
    const rec = await modelDownloader.pause(pack.id);
    if (rec) {
      setRecordsByPack((prev) => ({ ...prev, [pack.id]: rec }));
    }
  }

  async function handleDelete(pack: ModelPackSpec) {
    if (inferenceEngine.activePack?.id === pack.id) {
      await inferenceEngine.releaseMemoryOnBackground();
    }
    const rec = await modelDownloader.deleteDownloadedPack(pack);
    setRecordsByPack((prev) => ({ ...prev, [pack.id]: rec }));
    setFreeBytes(await getFreeStorageBytes());
  }

  async function handleLoadIntoLlama(pack: ModelPackSpec, rec: ModelDownloadRecord) {
    if (!rec.local_uri || rec.status !== 'ready') {
      Alert.alert('Model Not Ready', 'Download and verify SHA-256 first.');
      return;
    }
    setLoadingPackId(pack.id);
    try {
      await inferenceEngine.loadVerifiedModel(pack, rec.local_uri);
      await setAppSetting('active_pack_id', pack.id);
      await refreshState();
      Alert.alert('Model Active On-Device', `${pack.displayName} is loaded in llama.rn.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Cannot Load Native Model', msg);
    } finally {
      setLoadingPackId(null);
    }
  }

  async function handleUnloadModel() {
    await inferenceEngine.releaseMemoryOnBackground();
    await refreshState();
  }

  async function handleApplyLanBridge(nextEnabled: boolean) {
    setLanEnabled(nextEnabled);
    inferenceEngine.configureLanBridge({
      enabled: nextEnabled,
      hostUrl: lanUrl,
      modelTag: lanModel,
    });
    await Promise.all([
      setAppSetting('lan_ollama_enabled', String(nextEnabled)),
      setAppSetting('lan_ollama_url', lanUrl.trim()),
      setAppSetting('lan_ollama_model', lanModel.trim()),
    ]);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Device Hardware & Runtime Summary */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Device RAM & Inference Runtime</Text>
        <Text style={styles.rowText}>
          Device: <Text style={styles.bold}>{deviceProfile.deviceName}</Text> ({deviceProfile.osSummary})
        </Text>
        <Text style={styles.rowText}>
          Detected RAM:{' '}
          <Text style={styles.bold}>
            {deviceProfile.detectedRamGb} GB
            {deviceProfile.isRamEstimated ? ' (estimated fallback)' : ''}
          </Text>{' '}
          → Recommended Tier:{' '}
          <Text style={styles.tierBadgeText}>
            {deviceProfile.recommendedTier.toUpperCase()}
          </Text>
        </Text>
        <Text style={styles.rowText}>
          Free Storage:{' '}
          <Text style={styles.bold}>
            {freeBytes !== null ? formatBytes(freeBytes) : 'Unknown'}
          </Text>
        </Text>
        <Text style={styles.rowText}>
          Native C++ `llama.rn`:{' '}
          <Text style={[styles.bold, { color: nativeAvailable ? '#15803D' : '#B45309' }]}>
            {nativeAvailable
              ? 'Linked (Custom Dev Client / APK)'
              : 'Not Linked (Running inside Expo Go)'}
          </Text>
        </Text>
        <Text style={styles.rowText}>
          Active Engine: <Text style={styles.bold}>{metrics.backend}</Text>
          {metrics.activeModelId ? ` (${metrics.activeModelId})` : ''}
        </Text>
        {(metrics.lastChatLatencyMs !== null ||
          metrics.lastCorrectionLatencyMs !== null) && (
          <Text style={styles.telemetryText}>
            Last Chat: {metrics.lastChatLatencyMs ?? '—'} ms
            {metrics.lastTokensPerSec ? ` (${metrics.lastTokensPerSec} tok/s)` : ''} • Last
            Correction: {metrics.lastCorrectionLatencyMs ?? '—'} ms
          </Text>
        )}
      </View>

      {/* Network & Wi-Fi Guard */}
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.sectionTitle}>Wi-Fi-Only Download Guard</Text>
            <Text style={styles.subText}>
              Status:{' '}
              {!isOnline
                ? 'Offline'
                : isWifiConnected
                  ? 'Connected via Wi-Fi ✓'
                  : 'Cellular / Metered Data'}
            </Text>
          </View>
          <Switch value={wifiOnly} onValueChange={toggleWifiOnly} />
        </View>
      </View>

      {/* Model Packs + 7.5 KB Self-Test Probe */}
      {MODEL_PACKS.map((pack) => {
        const rec = recordsByPack[pack.id];
        const status = rec?.status ?? 'not_downloaded';
        const downloaded = rec?.downloaded_bytes ?? 0;
        const pct =
          pack.expectedBytes > 0
            ? Math.min(100, Math.round((downloaded * 100) / pack.expectedBytes))
            : 0;
        const isRecommended =
          !pack.isDiagnosticProbe && pack.tier === deviceProfile.recommendedTier;
        const isLoaded = inferenceEngine.activePack?.id === pack.id;

        return (
          <View
            key={pack.id}
            style={[styles.card, isRecommended && styles.recommendedCard]}
          >
            <View style={styles.packHeader}>
              <Text style={styles.packTitle}>{pack.displayName}</Text>
              {isRecommended && (
                <Text style={styles.recPill}>RECOMMENDED</Text>
              )}
            </View>
            <Text style={styles.subText}>
              Size: {formatBytes(pack.expectedBytes)} • License: {pack.license} • Min RAM:{' '}
              {pack.minRamGb} GB
            </Text>
            <Text style={styles.hashText}>
              Expected SHA-256: {pack.expectedSha256.slice(0, 20)}…
            </Text>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${status === 'ready' ? 100 : pct}%` },
                ]}
              />
            </View>
            <Text style={styles.statusLine}>
              Status: <Text style={styles.bold}>{status.toUpperCase()}</Text>
              {status === 'downloading' || status === 'paused'
                ? ` (${formatBytes(downloaded)} / ${formatBytes(pack.expectedBytes)} — ${pct}%)`
                : status === 'verifying'
                  ? ` (Hashing 3 MB chunks: ${verifyPctByPack[pack.id] ?? 0}%)`
                  : ''}
            </Text>
            {rec?.last_error ? (
              <Text style={styles.errorText}>{rec.last_error}</Text>
            ) : null}

            <View style={styles.btnRow}>
              {(status === 'not_downloaded' ||
                status === 'error' ||
                status === 'corrupt') && (
                <Pressable
                  style={styles.primaryBtn}
                  onPress={() => handleStartOrResume(pack)}
                >
                  <Text style={styles.primaryBtnText}>
                    {pack.isDiagnosticProbe
                      ? 'Run 2s Wi-Fi + SHA-256 Self-Test'
                      : `Download (${formatBytes(pack.expectedBytes)})`}
                  </Text>
                </Pressable>
              )}

              {status === 'downloading' && (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => handlePause(pack)}
                >
                  <Text style={styles.secondaryBtnText}>Pause</Text>
                </Pressable>
              )}

              {status === 'paused' && (
                <Pressable
                  style={styles.primaryBtn}
                  onPress={() => handleStartOrResume(pack)}
                >
                  <Text style={styles.primaryBtnText}>Resume Download</Text>
                </Pressable>
              )}

              {status === 'ready' && !pack.isDiagnosticProbe && (
                <Pressable
                  style={[styles.primaryBtn, isLoaded && styles.loadedBtn]}
                  onPress={() =>
                    isLoaded
                      ? handleUnloadModel()
                      : handleLoadIntoLlama(pack, rec!)
                  }
                  disabled={loadingPackId === pack.id}
                >
                  <Text style={styles.primaryBtnText}>
                    {loadingPackId === pack.id
                      ? 'Initializing llama.rn...'
                      : isLoaded
                        ? 'Active in RAM (Tap to Unload)'
                        : 'Load in llama.rn'}
                  </Text>
                </Pressable>
              )}

              {(status === 'ready' || status === 'paused') && (
                <Pressable
                  style={styles.dangerBtn}
                  onPress={() => handleDelete(pack)}
                >
                  <Text style={styles.dangerBtnText}>Delete</Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}

      {/* Expo Go Developer Helper: Optional LAN Ollama Bridge */}
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.sectionTitle}>Developer LAN Ollama Bridge (Expo Go)</Text>
            <Text style={styles.subText}>
              Test real LLM chat + grammar correction on your phone over Wi-Fi before
              building the Android NDK Dev Client.
            </Text>
          </View>
          <Switch value={lanEnabled} onValueChange={handleApplyLanBridge} />
        </View>
        <TextInput
          style={styles.input}
          value={lanUrl}
          onChangeText={setLanUrl}
          placeholder="http://192.168.1.10:11434"
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          value={lanModel}
          onChangeText={setLanModel}
          placeholder="qwen3:1.7b"
          autoCapitalize="none"
        />
        {lanEnabled && (
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => handleApplyLanBridge(true)}
          >
            <Text style={styles.secondaryBtnText}>Save LAN Endpoint</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  content: { padding: 12, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  recommendedCard: {
    borderColor: '#2563EB',
    borderWidth: 1.5,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  rowText: { fontSize: 13, color: '#334155', marginTop: 3 },
  subText: { fontSize: 12, color: '#475569', marginTop: 2 },
  hashText: { fontSize: 11, color: '#64748B', marginTop: 3, fontFamily: 'monospace' },
  telemetryText: {
    fontSize: 12,
    color: '#0369A1',
    marginTop: 6,
    fontWeight: '600',
  },
  bold: { fontWeight: '700', color: '#0F172A' },
  tierBadgeText: { fontWeight: '800', color: '#1D4ED8' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  packHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  packTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', flex: 1 },
  recPill: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1E40AF',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2563EB',
  },
  statusLine: { fontSize: 12, color: '#334155', marginTop: 6 },
  errorText: { fontSize: 12, color: '#DC2626', marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#1D4ED8',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  loadedBtn: { backgroundColor: '#15803D' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  dangerBtn: {
    backgroundColor: '#FEE2E2',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  dangerBtnText: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  input: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
});
