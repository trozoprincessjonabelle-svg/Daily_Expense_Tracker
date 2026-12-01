import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { SmoothPressable } from '@/components/SmoothPressable';
import { isEmergencyFundMovement } from '@/db/ledger';
import { useCurrentDate } from '@/hooks/useCurrentDate';
import { useLedgerTransactions } from '@/hooks/useLedgerTransactions';
import { availableBalanceThroughDate, formatMoney, sumByType } from '@/ledger/format';
import { useTheme } from '@/theme';

export function InsightsScreen({ embedded = false }: { embedded?: boolean }) {
  const theme = useTheme();
  const { transactions, loading } = useLedgerTransactions();
  const [cashflowPeriod, setCashflowPeriod] = useState<'week' | 'month' | 'year'>('month');
  const today = useCurrentDate();
  const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const yearKey = String(today.getFullYear());
  const month = transactions.filter(
    (transaction) => transaction.transaction_date.startsWith(monthKey)
  );
  const yearTransactions = transactions.filter(
    (transaction) => transaction.transaction_date.startsWith(yearKey)
  );
  const income = sumByType(month, 'income');
  const expenses = sumByType(month, 'expense');
  const todayKey = toDateKey(today);
  const weekStart = toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6));
  const weekTransactions = transactions.filter(
    (transaction) =>
      transaction.transaction_date >= weekStart && transaction.transaction_date <= todayKey
  );
  const weekIncome = sumByType(weekTransactions, 'income');
  const weekExpenses = sumByType(weekTransactions, 'expense');
  const previousWeekStart = toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13));
  const previousWeekEnd = toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7));
  const previousWeekTransactions = transactions.filter(
    (transaction) => transaction.transaction_date >= previousWeekStart
      && transaction.transaction_date <= previousWeekEnd
  );
  const previousWeekExpenses = sumByType(previousWeekTransactions, 'expense');
  const weeklyChange = previousWeekExpenses > 0
    ? ((weekExpenses - previousWeekExpenses) / previousWeekExpenses) * 100
    : null;
  const yearIncome = sumByType(yearTransactions, 'income');
  const yearExpenses = sumByType(yearTransactions, 'expense');
  const selectedIncome = cashflowPeriod === 'week'
    ? weekIncome
    : cashflowPeriod === 'month'
      ? income
      : yearIncome;
  const selectedExpenses = cashflowPeriod === 'week'
    ? weekExpenses
    : cashflowPeriod === 'month'
      ? expenses
      : yearExpenses;
  const netCashflow = selectedIncome - selectedExpenses;
  const categories = (() => {
    const sums = new Map<string, number>();
    for (const transaction of month) {
      if (transaction.type === 'expense' && !isEmergencyFundMovement(transaction)) {
        sums.set(transaction.category, (sums.get(transaction.category) ?? 0) + transaction.amount);
      }
    }
    return [...sums].sort((a, b) => b[1] - a[1]);
  })();
  const highest = categories[0]?.[1] ?? 0;
  const availableToSpend = availableBalanceThroughDate(transactions, todayKey);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      {!embedded && (
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: theme.text }]}>Insights</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 3 }}>See how your money is going</Text>
          </View>
        </View>
      )}
      {loading ? <ActivityIndicator color={theme.tint} style={styles.loader} /> : (
        <>
          <View style={styles.moneyFlowHeader}>
            <View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.sectionTitle, { color: theme.text }]}>Money Flow</Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 3 }}>
                Choose a time period to review.
              </Text>
            </View>
            <View style={[styles.cashflowPeriodSwitch, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {(['week', 'month', 'year'] as const).map((period) => {
                const selected = cashflowPeriod === period;
                return (
                  <SmoothPressable
                    key={period}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setCashflowPeriod(period)}
                    style={[styles.cashflowPeriodOption, selected && { backgroundColor: theme.buttonPrimary }]}
                  >
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: selected ? '#FFFFFF' : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {period === 'week' ? '7 days' : period === 'month' ? 'This month' : 'This year'}
                    </Text>
                  </SmoothPressable>
                );
              })}
            </View>
          </View>
          <View style={styles.moneyFlowSection}>
            <View style={[styles.moneyFlowHero, { backgroundColor: theme.buttonPrimary }]}>
              <Text style={[styles.safeLabel, { color: '#D1FAE5' }]}>Safe to spend today</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.balance}>{formatMoney(availableToSpend)}</Text>
            </View>

            <View style={[styles.flowSummaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.flowSummary}>
                <SpendingRing
                  income={selectedIncome}
                  expenses={selectedExpenses}
                />
                <View style={styles.flowAmounts}>
                  <FlowAmount
                    label="Money in"
                    amount={selectedIncome}
                    color={theme.success}
                  />
                  <FlowAmount
                    label="Money out"
                    amount={selectedExpenses}
                    color={theme.danger}
                  />
                  <FlowAmount
                    label="Cash flow net"
                    amount={netCashflow}
                    color={netCashflow < 0 ? theme.danger : theme.success}
                  />
                </View>
              </View>
            </View>

            <View style={[styles.shortSummary, { backgroundColor: theme.primarySoft, borderColor: theme.border }]}>
              <Text style={[styles.shortSummaryLabel, { color: theme.tint }]}>In short</Text>
              <Text style={[styles.shortSummaryText, { color: theme.text }]}>
                You have {formatMoney(availableToSpend)} safe to spend today
                {selectedExpenses > 0
                  ? ` and spent ${formatMoney(selectedExpenses)} in the selected period.`
                  : '.'}
              </Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Spending habits</Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 3 }}>Simple totals from your entries</Text>
            </View>
          </View>
          <View style={[styles.trendsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.trendRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.trendLabel, { color: theme.textSecondary }]}>This week vs last week</Text>
                {weeklyChange === null ? (
                  <Text style={[styles.trendEmptyValue, { color: theme.textSecondary }]}>
                    No previous-week comparison
                  </Text>
                ) : (
                  <Text style={[styles.trendValue, { color: weeklyChange > 0 ? theme.danger : theme.tint }]}>
                    {`${weeklyChange > 0 ? '+' : ''}${Math.round(weeklyChange)}%`}
                  </Text>
                )}
              </View>
              {weeklyChange !== null && (
                <View
                  style={[
                    styles.trendBadge,
                    { backgroundColor: weeklyChange > 0 ? theme.dangerSurface : theme.primarySoft },
                  ]}
                >
                  <Text
                    style={{
                      color: weeklyChange > 0 ? theme.danger : theme.tint,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {weeklyChange > 0 ? 'Higher' : weeklyChange < 0 ? 'Lower' : 'Same'}
                  </Text>
                </View>
              )}
            </View>
            {weeklyChange !== null && (
              <WeeklyComparisonChart
                lastWeek={previousWeekExpenses}
                thisWeek={weekExpenses}
              />
            )}
          </View>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Where your money went</Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 3 }}>Where your money is going this month</Text>
            </View>
            {categories.length > 0 && (
              <View
                accessible
                accessibilityLabel={`${categories.length} spending categories this month`}
                style={[styles.categoryCount, { backgroundColor: theme.card }]}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                  {`${categories.length} categories`}
                </Text>
              </View>
            )}
          </View>
          {categories.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.emptyIcon, { backgroundColor: `${theme.buttonPrimary}18` }]}>
                <Ionicons name="bar-chart-outline" size={24} color={theme.tint} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>Your insights will grow here</Text>
              <Text style={{ color: theme.textSecondary, marginTop: 6, textAlign: 'center', fontSize: 14, lineHeight: 20 }}>Record income and expenses to see your spending breakdown.</Text>
            </View>
          ) : (
            <View style={[styles.categoryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              {categories.map(([category, amount], index) => (
                <View key={category} style={styles.categoryRow}>
                  <View style={styles.categoryLine}>
                    <View style={styles.categoryLabel}>
                      <View style={[styles.categoryDot, { backgroundColor: theme.chartColors[index % theme.chartColors.length] }]} />
                      <Text style={[styles.categoryName, { color: theme.text }]}>{category}</Text>
                    </View>
                    <Text style={[styles.categoryAmount, { color: theme.text }]}>{formatMoney(amount)}</Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: theme.buttonSecondary }]}>
                    <View style={[styles.bar, { width: `${Math.max((amount / highest) * 100, 4)}%`, backgroundColor: theme.chartColors[index % theme.chartColors.length] }]} />
                  </View>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, lineHeight: 17 }}>
                    {expenses > 0 ? `${Math.round((amount / expenses) * 100)}% of spending` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text style={[styles.footnote, { color: theme.textSecondary }]}>
            Calculated on this device from transactions dated this month.
          </Text>
        </>
      )}
    </ScrollView>
  );
}

export default InsightsScreen;

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function SpendingRing({ income, expenses }: { income: number; expenses: number }) {
  const theme = useTheme();
  const size = 104;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const percent = income > 0
    ? Math.round(Math.min(expenses / income, 1) * 100)
    : expenses > 0 ? 100 : 0;
  const fraction = percent / 100;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${percent}% of money in spent`} style={styles.spendingRing}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={theme.success}
          strokeWidth={stroke}
          fill="none"
        />
        {fraction > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={theme.danger}
            strokeWidth={stroke}
            strokeLinecap="butt"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            strokeDashoffset={0}
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={styles.spendingRingCenter}>
        <Text style={[styles.spendingRingPercent, { color: theme.text }]}>{percent}%</Text>
        <Text style={[styles.spendingRingLabel, { color: theme.textSecondary }]}>spent</Text>
      </View>
    </View>
  );
}

function FlowAmount({ label, amount, color }: { label: string; amount: number; color: string }) {
  const theme = useTheme();
  return (
    <View style={styles.flowAmount}>
      <Text style={[styles.flowAmountLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.flowAmountValue, { color }]}>{formatMoney(amount)}</Text>
    </View>
  );
}

function WeeklyComparisonChart({ lastWeek, thisWeek }: { lastWeek: number; thisWeek: number }) {
  const theme = useTheme();
  const max = Math.max(lastWeek, thisWeek, 1);
  const bars = [
    { label: 'Last week', amount: lastWeek, color: `${theme.tint}45` },
    { label: 'This week', amount: thisWeek, color: theme.buttonPrimary },
  ] as const;

  return (
    <View
      accessible
      accessibilityLabel={`Last week ${formatMoney(lastWeek)}, This week ${formatMoney(thisWeek)}`}
      style={[styles.weeklyChart, { borderTopColor: theme.border }]}
    >
      <View style={[styles.weeklyBarsRow, { borderBottomColor: theme.border }]}>
        {bars.map((item) => {
          const heightPct = Math.max((item.amount / max) * 100, item.amount > 0 ? 12 : 4);
          return (
            <View key={item.label} style={styles.weeklyBarCol}>
              <Text style={[styles.weeklyBarAmount, { color: theme.text }]}>
                {formatMoney(item.amount)}
              </Text>
              <View style={styles.weeklyBarTrack}>
                <View
                  style={[
                    styles.weeklyBarFill,
                    { height: `${heightPct}%`, backgroundColor: item.color },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.weeklyLabelsRow}>
        {bars.map((item) => (
          <Text key={item.label} style={[styles.weeklyBarLabel, { color: theme.textSecondary }]}>
            {item.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 30, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  moneyFlowHero: { borderRadius: 22, padding: 20, minHeight: 140, justifyContent: 'center', overflow: 'hidden' },
  safeLabel: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  cardLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  balanceLabel: { color: '#D1FAE5', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  balance: { color: '#FFFFFF', fontSize: 34, fontWeight: '700', marginTop: 6, letterSpacing: -0.6 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  moneyFlowHeader: { gap: 12 },
  moneyFlowSection: { gap: 12 },
  cashflowPeriodSwitch: { width: '100%', maxWidth: 280, minWidth: 0, flexDirection: 'row', padding: 4, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth },
  cashflowPeriodOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, borderRadius: 10 },
  flowSummary: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 2 },
  flowSummaryCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16 },
  spendingRing: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  spendingRingCenter: { alignItems: 'center' },
  spendingRingPercent: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  spendingRingLabel: { fontSize: 12, marginTop: 2 },
  flowAmounts: { flex: 1, gap: 10 },
  flowAmount: { gap: 2 },
  flowAmountLabel: { fontSize: 13 },
  flowAmountValue: { fontSize: 17, fontWeight: '700' },
  shortSummary: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 15, paddingVertical: 13, gap: 5 },
  shortSummaryLabel: { fontSize: 12, fontWeight: '700' },
  shortSummaryText: { fontSize: 14, lineHeight: 20 },
  categoryCount: { minHeight: 26, paddingHorizontal: 8, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  trendsCard: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 14 },
  trendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  trendLabel: { fontSize: 14, lineHeight: 20 },
  trendValue: { fontSize: 21, fontWeight: '700', marginTop: 5 },
  trendEmptyValue: { fontSize: 15, fontWeight: '600', marginTop: 5 },
  trendBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  weeklyChart: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 6 },
  weeklyBarsRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  weeklyBarCol: { flex: 1, alignItems: 'center', gap: 6 },
  weeklyBarAmount: { fontSize: 12.5, fontWeight: '700' },
  weeklyBarTrack: { height: 68, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  weeklyBarFill: { width: 38, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  weeklyLabelsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 12 },
  weeklyBarLabel: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  categoryCard: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 16 },
  categoryRow: { gap: 8 },
  categoryLine: { flexDirection: 'row', justifyContent: 'space-between' },
  categoryLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryName: { fontSize: 15, fontWeight: '600' },
  categoryAmount: { fontSize: 14.5, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 3 },
  empty: { alignItems: 'center', padding: 24, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  emptyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 10 },
  footnote: { fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  loader: { padding: 40 },
});
