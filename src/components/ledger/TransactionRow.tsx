import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '@/components/LocalizedText';
import type { LedgerTransaction } from '@/db/ledger';
import { formatDate, formatMoney } from '@/ledger/format';
import { useTheme } from '@/theme';
import { useSettings } from '@/settings/SettingsContext';
import { SmoothPressable } from '../SmoothPressable';

export function TransactionRow({
  transaction,
  onPress,
  timeLabel,
  timeInDetails = false,
}: {
  transaction: LedgerTransaction;
  onPress?: () => void;
  timeLabel?: string;
  timeInDetails?: boolean;
}) {
  const theme = useTheme();
  const { settings } = useSettings();
  const income = transaction.type === 'income';
  const goalContribution = transaction.type === 'savings';
  const addedToSavings = transaction.category === 'Savings'
    && transaction.note === 'Added to emergency fund';
  const transferToSavings = transaction.category === 'Emergency fund transfer'
    && transaction.note === 'Transfer to emergency fund';
  const transferToWallet = transaction.category === 'Emergency fund transfer'
    && transaction.note === 'Returned to wallet';
  const spentFromSavings = transaction.type === 'expense'
    && transaction.category === 'Emergency fund';
  const savingsGoalRefund = transaction.type === 'income'
    && transaction.category === 'Savings goal refund';
  const upcomingEventPayment = transaction.note === 'Upcoming event payment';
  const transfer = addedToSavings || transferToSavings || transferToWallet || spentFromSavings || savingsGoalRefund;
  let displayTitle: string;
  if (goalContribution) {
    displayTitle = `${settings.language === 'tl' ? 'Layunin sa ipon' : 'Savings goal'}: ${transaction.note}`;
  } else if (upcomingEventPayment) {
    displayTitle = transaction.category;
  } else if (savingsGoalRefund) {
    displayTitle = `Returned: ${transaction.note.replace(/^Deleted goal:\s*/, '')}`;
  } else if (transferToWallet) {
    displayTitle = 'Transfer to wallet';
  } else if (addedToSavings || transferToSavings) {
    displayTitle = 'Transfer to savings';
  } else if (spentFromSavings) {
    displayTitle = 'Transfer from savings';
  } else {
    displayTitle = transaction.note || transaction.category;
  }
  let displayType: string;
  if (goalContribution) {
    displayType = 'Savings goal contribution';
  } else if (upcomingEventPayment) {
    displayType = 'Upcoming event payment';
  } else if (savingsGoalRefund) {
    displayType = 'Savings goal refund';
  } else if (addedToSavings) {
    displayType = 'Emergency fund contribution';
  } else if (transferToSavings || transferToWallet) {
    displayType = 'Emergency fund transfer';
  } else if (spentFromSavings) {
    displayType = 'Emergency fund expense';
  } else {
    displayType = income ? 'Income' : 'Expense';
  }
  const translateTitle = !goalContribution
    && !upcomingEventPayment
    && !savingsGoalRefund
    && (transfer || transaction.category === 'Emergency fund' || !transaction.note);
  const showCategoryInDetails = !upcomingEventPayment
    && !goalContribution
    && !savingsGoalRefund
    && !addedToSavings
    && !transferToSavings
    && !transferToWallet
    && !spentFromSavings
    && Boolean(transaction.note);
  const amountSign = goalContribution
    ? '→ '
    : savingsGoalRefund
      ? '← '
      : transferToWallet || (income && !addedToSavings) ? '+' : '-';
  const categoryIcon: React.ComponentProps<typeof Ionicons>['name'] =
    upcomingEventPayment ? 'calendar-outline'
      : goalContribution ? 'wallet-outline'
      : transfer ? 'swap-horizontal-outline'
      : transaction.category === 'Food' ? 'restaurant-outline'
      : transaction.category === 'Transport' ? 'car-outline'
        : transaction.category === 'School supplies' ? 'book-outline'
          : transaction.category === 'Projects & printing' ? 'document-text-outline'
            : transaction.category === 'Tuition & school fees' ? 'school-outline'
              : transaction.category === 'Load & data' ? 'phone-portrait-outline'
                : transaction.category === 'Personal care' ? 'heart-outline'
                  : transaction.category === 'Entertainment' ? 'game-controller-outline'
          : transaction.category === 'Shopping' ? 'bag-handle-outline'
            : transaction.category === 'Health' ? 'heart-outline'
              : income ? 'wallet-outline' : 'ellipsis-horizontal-circle-outline';
  const tone = transfer || goalContribution
    ? theme.savings
    : income && !addedToSavings ? theme.success : theme.danger;
  const iconTone = upcomingEventPayment ? theme.event : goalContribution ? theme.savings : tone;
  return (
    <SmoothPressable
      disabled={!onPress || goalContribution || Boolean(transaction.savings_goal_id)}
      onPress={onPress}
      accessibilityLabel={`${displayTitle}, ${displayType}, ${amountSign}${formatMoney(transaction.amount)}`}
      accessibilityHint={onPress && !goalContribution && !transaction.savings_goal_id ? 'Tap to edit this transaction' : undefined}
      style={[styles.row, onPress && styles.pressableRow]}
    >
      <View style={[styles.icon, { backgroundColor: `${iconTone}18` }]}>
        {goalContribution ? (
          <MaterialCommunityIcons name="piggy-bank" size={19} color={iconTone} />
        ) : (
          <Ionicons name={categoryIcon} size={19} color={iconTone} />
        )}
      </View>
      <View style={styles.details}>
        <Text translate={translateTitle} numberOfLines={1} style={[styles.category, { color: theme.text }]}>
          {displayTitle}
        </Text>
        <Text numberOfLines={1} style={[styles.caption, { color: theme.textSecondary }]}>
          <Text style={[styles.caption, { color: theme.textSecondary }]}>{displayType}</Text>
          {showCategoryInDetails && (
            <Text translate={false} style={[styles.caption, { color: theme.textSecondary }]}>{` · ${transaction.category}`}</Text>
          )}
          {timeInDetails && (
            <Text translate={false} style={[styles.caption, { color: theme.textSecondary }]}>{` · ${timeLabel ?? formatDate(transaction.transaction_date, settings.language)}`}</Text>
          )}
        </Text>
      </View>
      <View style={styles.amountBlock}>
        <Text style={[styles.amount, { color: tone }]}>
          {amountSign}{formatMoney(transaction.amount)}
        </Text>
        {!timeInDetails && (
          <Text style={[styles.caption, { color: theme.textSecondary }]}>
            {timeLabel ?? formatDate(transaction.transaction_date, settings.language)}
          </Text>
        )}
      </View>
    </SmoothPressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  pressableRow: { borderRadius: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, gap: 3, minWidth: 0 },
  category: { fontSize: 14.5, fontWeight: '600', letterSpacing: -0.2 },
  caption: { fontSize: 12 },
  amountBlock: { alignItems: 'flex-end', gap: 3 },
  amount: { fontSize: 14.5, fontWeight: '700', letterSpacing: -0.2 },
});
