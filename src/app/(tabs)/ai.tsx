import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChatExperience } from './chat';
import { useTheme } from '@/theme';

export default function AiScreen() {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ChatExperience coachMode embedded />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
