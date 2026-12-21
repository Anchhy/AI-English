import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { voiceTtsService } from '../services/voiceTtsService';

interface Props {
  text: string;
}

/**
 * Weeks 17-18: Tap-a-Word Replay component.
 * Renders an assistant reply so tapping any individual English word plays its
 * pronunciation offline at 0.8x clarity.
 */
export function TapWordText({ text }: Props) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const tokens = text.split(/(\s+)/);

  return (
    <View style={styles.wrap}>
      {tokens.map((tok, idx) => {
        if (/^\s+$/.test(tok) || tok.length === 0) {
          return <Text key={idx}>{tok}</Text>;
        }
        const isHighlighted = activeIdx === idx;
        return (
          <Pressable
            key={idx}
            onPress={() => {
              setActiveIdx(idx);
              voiceTtsService.speakSingleWord(tok);
            }}
            style={[styles.wordBtn, isHighlighted && styles.wordHighlighted]}
          >
            <Text style={[styles.wordText, isHighlighted && styles.wordTextHighlighted]}>
              {tok}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  wordBtn: {
    borderRadius: 4,
    paddingHorizontal: 1,
  },
  wordHighlighted: {
    backgroundColor: '#DBEAFE',
  },
  wordText: {
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 21,
  },
  wordTextHighlighted: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
});
