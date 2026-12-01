import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TransactionForm } from '@/components/ledger/TransactionForm';
import { useLedgerTransactions } from '@/hooks/useLedgerTransactions';
import { useCurrentDateKey } from '@/hooks/useCurrentDate';
import { balanceThroughDate } from '@/ledger/format';
import { useTheme } from '@/theme';

export default function AddTransactionScreen() {
  const theme = useTheme();
  const { transactions, loading, save } = useLedgerTransactions();
  const todayKey = useCurrentDateKey();
  const regularBalance = balanceThroughDate(transactions, todayKey);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <TransactionForm
        visible
        transaction={null}
        initialType="expense"
        regularBalance={loading ? undefined : regularBalance}
        quickEntry
        closeOnSave={false}
        presentation="inline"
        showCloseButton={false}
        onClose={() => undefined}
        onSave={save}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
