import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { formatMoney } from '@/ledger/format';
import { colors, useTheme } from '@/theme';
import { Button } from '../Button';

export function CriticalLowCashModal({
  visible,
  remaining,
  percent,
  onClose,
}: {
  visible: boolean;
  remaining: number;
  percent: number;
  onClose: () => void;
}) {
  const theme = useTheme();
  const player = useAudioPlayer(require('../../../assets/sounds/low-cash.wav'));
  const playedForVisible = useRef(false);
  const alertColor = colors.warningRose;

  useEffect(() => {
    if (!visible) {
      playedForVisible.current = false;
      return;
    }
    if (playedForVisible.current) return;
    playedForVisible.current = true;
    let cancelled = false;
    void (async () => {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (cancelled) return;
      await player.seekTo(0);
      if (cancelled) return;
      player.play();
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [player, visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: colors.warningRoseBorder }]}>
          <View style={[styles.icon, { backgroundColor: colors.warningRoseSurface }]}>
            <Ionicons name="warning" size={25} color={alertColor} />
          </View>
          <Text style={[styles.eyebrow, { color: alertColor }]}>LOW-CASH ALERT</Text>
          <Text style={[styles.title, { color: theme.text }]}>Money is running very low</Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            Money left: {formatMoney(remaining)} ({percent}%). Check today’s remaining expenses.
          </Text>
          <Button
            label="Got it"
            icon="checkmark"
            onPress={onClose}
            style={[styles.button, { borderWidth: 1, borderColor: colors.warningRose }]}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(20, 16, 20, 0.42)' },
  card: { width: '100%', maxWidth: 360, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 22, alignItems: 'center' },
  icon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 7 },
  body: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  button: { alignSelf: 'stretch', marginTop: 20 },
});
