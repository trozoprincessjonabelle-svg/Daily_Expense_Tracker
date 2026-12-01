import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { DailySummaryModal } from '@/components/ledger/DailySummaryModal';
import { HomeNotificationsModal } from '@/components/ledger/HomeNotificationsModal';
import { CriticalLowCashModal } from '@/components/ledger/CriticalLowCashModal';
import { CalculatorModal } from '@/components/ledger/CalculatorModal';
import { TransactionForm } from '@/components/ledger/TransactionForm';
import { TransactionRow } from '@/components/ledger/TransactionRow';
import { useLedgerFeatures } from '@/hooks/useLedgerFeatures';
import { useCurrentDateKey } from '@/hooks/useCurrentDate';
import { useLedgerTransactions } from '@/hooks/useLedgerTransactions';
import { dailyLedgerSummary, formatDate, formatMoney, formatTime } from '@/ledger/format';
import {
  isEmergencyFundMovement,
  isSavingsGoalRefund,
  listTransactions,
  SAVINGS_GOAL_REFUND_DELETE_WARNING,
  type LedgerTransaction,
} from '@/db/ledger';
import { useSettings } from '@/settings/SettingsContext';
import { colors, useTheme } from '@/theme';
import { SmoothPressable } from '@/components/SmoothPressable';
import { confirmAction, showMessage } from '@/utils/confirm';
import { loadNotificationsReadAt, markNotificationsRead } from '@/ledger/notifications';
import { loadRecentActivityResetAt, resetRecentActivity } from '@/ledger/recentActivity';
import { loadDailySummaryHandledDate, markDailySummaryHandled } from '@/ledger/dailySummary';
import { DEFAULT_LOW_CASH_PERCENT, loadLowCashPercent } from '@/ledger/lowCash';
import { formatDueWhenLabel, getDueSoonEvents } from '@/ledger/upcomingAlerts';

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { settings } = useSettings();
  const { transactions, loading, save, remove } = useLedgerTransactions();
  const { events, loading: eventsLoading } = useLedgerFeatures();
  const [editingTransaction, setEditingTransaction] = useState<LedgerTransaction | null>(null);
  const [calculatorVisible, setCalculatorVisible] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [notificationsReadAt, setNotificationsReadAt] = useState<number | null>(null);
  const [lowCashPercent, setLowCashPercent] = useState(DEFAULT_LOW_CASH_PERCENT);
  const [lowCashLoaded, setLowCashLoaded] = useState(false);
  const todayKey = useCurrentDateKey();
  const [criticalAlertDismissed, setCriticalAlertDismissed] = useState(false);
  const [prevAlertReached, setPrevAlertReached] = useState(false);
  const [prevTodayKey, setPrevTodayKey] = useState(todayKey);
  const [lowCashAlertRead, setLowCashAlertRead] = useState(false);
  const [upcomingAlertReadSignature, setUpcomingAlertReadSignature] = useState('');
  const [shownUpcomingSignature, setShownUpcomingSignature] = useState('');
  const [upcomingPopupVisible, setUpcomingPopupVisible] = useState(false);
  const [popupAnim] = useState(() => new Animated.Value(0));
  const [dailySummary, setDailySummary] = useState<{ date: string; transactions: typeof transactions } | null>(null);
  const [recentActivityResetAt, setRecentActivityResetAt] = useState(0);
  const [recentActivityReady, setRecentActivityReady] = useState(false);
  const [resettingRecentActivity, setResettingRecentActivity] = useState(false);
  const greeting = getGreeting(new Date().getHours());
  const cashFlowSummary = dailyLedgerSummary(transactions, todayKey);
  const {
    income: todayIncome,
    expenses: todayExpenses,
    savings: todaySavings,
    carryover,
    balance,
    availableToday,
    remainingPercent,
  } = cashFlowSummary;
  const dailyRemaining = balance;
  const breakdownItems = [
    ...(carryover !== 0 ? [{ label: 'Carried over', value: formatMoney(carryover) }] : []),
    ...(todaySavings !== 0 ? [{ label: 'Saved to goals', value: formatMoney(todaySavings) }] : []),
  ];
  const dataReady = !loading && lowCashLoaded;
  const hasValidAlertBase = availableToday > 0 && remainingPercent !== null;
  const alertThresholdReached = dataReady
    && hasValidAlertBase
    && remainingPercent <= lowCashPercent;
  const showLowCashWarning = alertThresholdReached;
  const lowCashTone = alertThresholdReached
    ? {
      color: colors.warningRose,
      background: colors.warningRoseBg,
      border: colors.warningRoseBorder,
    }
    : { color: theme.textSecondary, background: theme.card, border: theme.border };
  const dueSoonEvents = getDueSoonEvents(events, todayKey);
  const dueSoonSignature = dueSoonEvents.map((item) => `${item.event.id}:${item.event.event_date}`).join('|');
  const dueSoonIds = new Set(dueSoonEvents.map((item) => item.event.id));
  const lowCashUnread = alertThresholdReached
    && notificationsReadAt !== null
    && !lowCashAlertRead
    ? 1
    : 0;
  const unreadEventsCount = notificationsReadAt === null
    ? 0
    : events.filter((event) => (
      event.created_at > notificationsReadAt
      || (dueSoonIds.has(event.id) && upcomingAlertReadSignature !== dueSoonSignature)
    )).length;
  const notificationCount = notificationsReadAt === null
    ? 0
    : unreadEventsCount
      + transactions.filter((transaction) => transaction.created_at > notificationsReadAt).length
      + lowCashUnread;
  const recentTransactions = transactions
    .filter((transaction) => transaction.created_at > recentActivityResetAt)
    .sort((a, b) => b.created_at - a.created_at)
    .slice(0, 5);
  const recentActivityDate = recentTransactions[0]?.transaction_date;
  if (todayKey !== prevTodayKey) {
    setPrevTodayKey(todayKey);
    if (criticalAlertDismissed) {
      setCriticalAlertDismissed(false);
    }
  }
  if (dataReady && alertThresholdReached !== prevAlertReached) {
    setPrevAlertReached(alertThresholdReached);
    if (!alertThresholdReached) {
      if (lowCashAlertRead) setLowCashAlertRead(false);
      if (criticalAlertDismissed) setCriticalAlertDismissed(false);
    }
  }
  if (
    !loading
    && !eventsLoading
    && dailySummary === null
    && dueSoonSignature.length > 0
    && dueSoonSignature !== shownUpcomingSignature
  ) {
    setShownUpcomingSignature(dueSoonSignature);
    setUpcomingPopupVisible(true);
  }
  const showCriticalAlert = alertThresholdReached
    && dailySummary === null
    && !criticalAlertDismissed;

  useEffect(() => {
    if (!upcomingPopupVisible) return;
    popupAnim.setValue(0);
    Animated.timing(popupAnim, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(popupAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setUpcomingPopupVisible(false);
      });
    }, 3000);

    return () => clearTimeout(timer);
  }, [popupAnim, upcomingPopupVisible]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadNotificationsReadAt()
        .then((timestamp) => { if (active) setNotificationsReadAt(timestamp); })
        .catch((error: unknown) => showMessage(
          'Unable to load notification status',
          error instanceof Error ? error.message : 'Please try again.'
        ));
      return () => { active = false; };
    }, [])
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!recentActivityReady || dailySummary !== null) return () => { active = false; };

      const checkDailySummary = async () => {
        const yesterday = new Date(`${todayKey}T12:00:00`);
        yesterday.setDate(yesterday.getDate() - 1);
        const summaryDate = toDateKey(yesterday);
        const handledDate = await loadDailySummaryHandledDate();
        if (!active || handledDate === summaryDate) return;

        const dayTransactions = (await listTransactions())
          .filter((transaction) => transaction.transaction_date === summaryDate);
        if (!active) return;
        if (dayTransactions.length > 0) {
          setDailySummary({ date: summaryDate, transactions: dayTransactions });
          return;
        }

        const resetAt = await resetRecentActivity();
        await markDailySummaryHandled(summaryDate);
        if (active) setRecentActivityResetAt(resetAt);
      };

      checkDailySummary().catch((error: unknown) => showMessage(
        'Unable to load daily recap',
        error instanceof Error ? error.message : 'Please try again.'
      ));
      return () => { active = false; };
    }, [dailySummary, recentActivityReady, todayKey])
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadRecentActivityResetAt()
        .then((timestamp) => {
          if (active) {
            setRecentActivityResetAt(timestamp);
            setRecentActivityReady(true);
          }
        })
        .catch((error: unknown) => showMessage(
          'Unable to load recent activity',
          error instanceof Error ? error.message : 'Please try again.'
        ));
      return () => { active = false; };
    }, [])
  );

  const closeDailySummary = async () => {
    if (!dailySummary || resettingRecentActivity) return;
    setResettingRecentActivity(true);
    try {
      const resetAt = await resetRecentActivity();
      await markDailySummaryHandled(dailySummary.date);
      setRecentActivityResetAt(resetAt);
      setDailySummary(null);
    } catch (error) {
      showMessage(
        'Unable to close daily recap',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setResettingRecentActivity(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadLowCashPercent()
        .then((percent) => {
          if (active) {
            setLowCashPercent(percent);
            setLowCashLoaded(true);
          }
        })
        .catch((error: unknown) => {
          if (active) setLowCashLoaded(true);
          showMessage(
            'Unable to load low-cash alert',
            error instanceof Error ? error.message : 'Please try again.'
          );
        });
      return () => { active = false; };
    }, [])
  );

  const markAllRead = async () => {
    try {
      setNotificationsReadAt(await markNotificationsRead());
      setLowCashAlertRead(true);
      setUpcomingAlertReadSignature(dueSoonSignature);
    } catch (error) {
      showMessage(
        'Unable to mark notifications as read',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  const deleteRecentTransaction = (transaction: LedgerTransaction) => {
    if (isSavingsGoalRefund(transaction)) {
      showMessage('Savings goal refund cannot be deleted', SAVINGS_GOAL_REFUND_DELETE_WARNING);
      return;
    }
    confirmAction(
      'Are you sure you want to delete this transaction?',
      `${transaction.category} · ${formatMoney(transaction.amount)}. ${transaction.type === 'savings' ? 'This also reduces the savings goal progress and returns the amount to your available balance. ' : isEmergencyFundMovement(transaction) ? 'This will also update your emergency fund balance. ' : ''}This cannot be undone.`,
      'Delete',
      () => remove(transaction.id)
    );
  };

  const dismissCriticalAlert = () => {
    setCriticalAlertDismissed(true);
  };

  const nearestDue = dueSoonEvents[0] ?? null;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.brandRow}>
            <View
              accessible
              accessibilityLabel="Expense Tracker logo"
              style={[
                styles.brandLogo,
                { overflow: 'hidden' },
                settings.theme === 'light' && { backgroundColor: '#FFFFFF' },
              ]}
            >
              <Image
                source={require('../../../assets/images/expense-tracker-header-logo.png')}
                style={styles.brandLogo}
                resizeMode="cover"
              />
            </View>
            <Text numberOfLines={1} style={[styles.appName, { color: theme.text }]}>
              Expense Tracker
            </Text>
          </View>
          <View style={styles.headerActions}>
            <SmoothPressable
              accessibilityRole="button"
              accessibilityLabel={`Notifications${notificationCount > 0 ? `, ${notificationCount > 9 ? '9 or more' : notificationCount} unread updates` : ''}`}
              onPress={() => setNotificationsVisible(true)}
              style={[
                styles.headerIconButton,
                {
                  backgroundColor: notificationCount > 0 ? `${theme.tint}14` : theme.card,
                  borderColor: notificationCount > 0 ? `${theme.tint}50` : theme.border,
                },
              ]}
            >
              <Ionicons name="notifications-outline" size={20} color={theme.tint} />
              {notificationCount > 0 && (
                <View
                  style={[
                    styles.notificationBadge,
                    { backgroundColor: alertThresholdReached ? colors.warningRose : theme.danger },
                  ]}
                >
                  <Text style={styles.notificationBadgeText}>{notificationCount > 9 ? '9+' : notificationCount}</Text>
                </View>
              )}
            </SmoothPressable>
            <SmoothPressable
              accessibilityRole="button"
              accessibilityLabel="History"
              accessibilityHint="Opens transaction history"
              onPress={() => router.push('/history')}
              style={[styles.headerIconButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Ionicons name="time-outline" size={20} color={theme.tint} />
            </SmoothPressable>
          </View>
        </View>
        <View style={styles.greetingWrap}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.greeting, { color: theme.text }]}
          >
            {greeting}
            {settings.nickname && (
              <Text translate={false}>, {settings.nickname}</Text>
            )}
          </Text>
          <Text style={[styles.subGreeting, { color: theme.textSecondary }]}>
            {formatDate(todayKey, settings.language)}
          </Text>
        </View>
      </View>

      {showLowCashWarning && (
        <View style={[styles.lowCashCard, { backgroundColor: lowCashTone.background, borderColor: lowCashTone.border }]}>
          <View style={[styles.lowCashIcon, { backgroundColor: `${lowCashTone.color}18` }]}>
            <Ionicons name="warning-outline" size={18} color={lowCashTone.color} />
          </View>
          <View style={styles.lowCashCopy}>
            <Text style={[styles.lowCashTitle, { color: lowCashTone.color }]}>
              Very low balance
            </Text>
            <Text style={[styles.lowCashText, { color: theme.textSecondary }]}>
              Only{' '}
              <Text style={{ color: lowCashTone.color, fontWeight: '700' }}>
                {remainingPercent}%
              </Text>{' '}
              left. At or below your {lowCashPercent}% alert limit.
            </Text>
          </View>
        </View>
      )}

      <View style={[styles.balanceCard, { backgroundColor: theme.buttonPrimary }]}>
        <Text style={styles.balanceLabel}>Available Balance</Text>
        <View style={styles.balanceContentRow}>
          <BudgetUsageRing percent={remainingPercent} color={theme.accent} />
          <View style={styles.balanceTextCol}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.balance}>
              {formatMoney(balance)}
            </Text>
            {availableToday > 0 && (
              <Text translate={false} style={styles.balanceMeta}>
                {`left of ${formatMoney(availableToday)} today`}
              </Text>
            )}
          </View>
          <View style={styles.balanceActionCol}>
            <SmoothPressable
              accessibilityRole="button"
              accessibilityLabel="Open calculator"
              onPress={() => setCalculatorVisible(true)}
              style={[
                styles.calculatorButton,
                { backgroundColor: settings.theme === 'light' ? '#FFFFFF' : '#000000' },
              ]}
            >
              <Ionicons
                name="calculator-outline"
                size={21}
                color={settings.theme === 'light' ? theme.tint : theme.accent}
              />
            </SmoothPressable>
          </View>
        </View>

        {breakdownItems.length === 1 ? (
          <View style={styles.balanceBreakdownSingle}>
            <Text translate={false} style={styles.breakdownSingleText}>
              {`${breakdownItems[0].label}: ${breakdownItems[0].value}`}
            </Text>
          </View>
        ) : breakdownItems.length > 1 ? (
          <View style={styles.balanceBreakdown}>
            {breakdownItems.map((item) => (
              <View key={item.label} style={styles.breakdownItem}>
                <Text style={styles.breakdownLabel}>{item.label}</Text>
                <Text translate={false} style={styles.breakdownValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.summaryRow}>
        <SummaryCard label="Income today" amount={todayIncome} icon="arrow-down" color={theme.success} />
        <SummaryCard label="Expenses today" amount={todayExpenses} icon="arrow-up" color={theme.danger} />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Activity</Text>
        <SmoothPressable onPress={() => router.push('/history')}>
          <View style={styles.seeAll}>
            <Text style={{ color: theme.tint, fontWeight: '600', fontSize: 13 }}>See all</Text>
            <Ionicons name="chevron-forward" size={14} color={theme.tint} />
          </View>
        </SmoothPressable>
      </View>
      {loading ? (
        <ActivityIndicator color={theme.tint} style={styles.loader} />
      ) : recentTransactions.length === 0 ? (
        <EmptyState
          text={transactions.length === 0
            ? 'No transactions today yet.'
            : 'No recent activity. Your transactions are still saved in History.'}
        />
      ) : (
        <View style={[styles.listCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {recentTransactions.map((transaction, index) => (
            <View
              key={transaction.id}
              style={[
                styles.activityRow,
                index < recentTransactions.length - 1 && { borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth },
              ]}
            >
              <View style={styles.transactionItem}>
                <TransactionRow
                  transaction={transaction}
                  onPress={!isEmergencyFundMovement(transaction)
                    && transaction.type !== 'savings'
                    && !transaction.savings_goal_id
                    ? () => setEditingTransaction(transaction)
                    : undefined}
                  timeLabel={transaction.transaction_date === recentActivityDate
                    ? formatTime(transaction.created_at, settings.language)
                    : `${formatDate(transaction.transaction_date, settings.language)} · ${formatTime(transaction.created_at, settings.language)}`}
                />
              </View>
              <SmoothPressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${transaction.category} transaction`}
                onPress={() => deleteRecentTransaction(transaction)}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && { backgroundColor: theme.dangerSurface },
                ]}
              >
                {({ pressed }) => (
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={pressed ? theme.danger : theme.textSecondary}
                  />
                )}
              </SmoothPressable>
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.offlineNote, { color: theme.textSecondary }]}>
        Your money data stays on this device
      </Text>
      <HomeNotificationsModal
        visible={notificationsVisible}
        events={events}
        transactions={transactions}
        lowCashAlert={
          alertThresholdReached && remainingPercent !== null
            ? {
              remaining: dailyRemaining,
              percent: remainingPercent,
              limit: lowCashPercent,
              triggeredAt: Math.max(
                0,
                ...events.map((event) => event.created_at),
                ...transactions.map((transaction) => transaction.created_at)
              ) + 1,
            }
            : null
        }
        todayKey={todayKey}
        loading={loading || eventsLoading}
        unreadCount={notificationCount}
        onClose={() => setNotificationsVisible(false)}
        onMarkAllRead={() => void markAllRead()}
      />
      <DailySummaryModal
        visible={dailySummary !== null}
        date={dailySummary?.date ?? todayKey}
        transactions={dailySummary?.transactions ?? []}
        closing={resettingRecentActivity}
        onClose={() => void closeDailySummary()}
      />
      <CriticalLowCashModal
        visible={showCriticalAlert}
        remaining={dailyRemaining}
        percent={remainingPercent ?? 0}
        onClose={dismissCriticalAlert}
      />
      <CalculatorModal
        visible={calculatorVisible}
        onClose={() => setCalculatorVisible(false)}
      />
      {editingTransaction && (
        <TransactionForm
          key={`edit-${editingTransaction.id}`}
          visible
          transaction={editingTransaction}
          onClose={() => setEditingTransaction(null)}
          onSave={save}
        />
      )}
      </ScrollView>
      {upcomingPopupVisible && nearestDue && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.upcomingToastWrap,
            {
              top: insets.top + 8,
              opacity: popupAnim,
              transform: [
                {
                  translateY: popupAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-18, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <SmoothPressable
            accessibilityRole="button"
            accessibilityLabel="Upcoming cost reminder"
            onPress={() => {
              setUpcomingPopupVisible(false);
              setNotificationsVisible(true);
            }}
            style={[
              styles.upcomingToast,
              {
                backgroundColor: theme.card,
                borderColor: nearestDue.daysUntil <= 1 ? colors.warningRoseBorder : theme.border,
              },
            ]}
          >
            <View
              style={[
                styles.upcomingToastIcon,
                {
                  backgroundColor: nearestDue.daysUntil <= 1
                    ? colors.warningRoseBg
                    : `${theme.tint}18`,
                },
              ]}
            >
              <Ionicons
                name="alarm-outline"
                size={18}
                color={nearestDue.daysUntil <= 1 ? colors.warningRose : theme.tint}
              />
            </View>
            <View style={styles.upcomingToastCopy}>
              <Text numberOfLines={1} style={[styles.upcomingToastTitle, { color: theme.text }]}>
                {dueSoonEvents.length > 1
                  ? `${dueSoonEvents.length} upcoming costs soon`
                  : `Upcoming (${formatDueWhenLabel(nearestDue.daysUntil, settings.language)}): ${nearestDue.event.title}`}
              </Text>
              <Text numberOfLines={1} style={[styles.upcomingToastBody, { color: theme.textSecondary }]}>
                {dueSoonEvents.length > 1
                  ? `${nearestDue.event.title} (${formatDueWhenLabel(nearestDue.daysUntil, settings.language)})${nearestDue.event.amount > 0 ? ` · ${formatMoney(nearestDue.event.amount)}` : ''}`
                  : `${formatDate(nearestDue.event.event_date, settings.language)}${nearestDue.event.amount > 0 ? ` · ${formatMoney(nearestDue.event.amount)}` : ''}`}
              </Text>
            </View>
          </SmoothPressable>
        </Animated.View>
      )}
    </View>
  );
}

function SummaryCard({ label, amount, icon, color }: {
  label: string;
  amount: number;
  icon: 'arrow-down' | 'arrow-up';
  color: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.summaryHeading}>
        <View style={[styles.summaryIcon, { backgroundColor: `${color}14` }]}>
          <Ionicons name={icon} size={15} color={color} />
        </View>
        <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '500' }}>{label}</Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.summaryAmount, { color }]}>
        {formatMoney(amount)}
      </Text>
    </View>
  );
}

function BudgetUsageRing({ percent, color }: { percent: number | null; color: string }) {
  const size = 64;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = percent === null ? 0 : Math.min(Math.max(percent / 100, 0), 1);
  const label = percent === null ? 'No available money today' : `${percent}% of today’s available regular balance left`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={styles.budgetUsageRing}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#FFFFFF30"
          strokeWidth={stroke}
          fill="none"
        />
        {fraction > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - fraction)}
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={styles.budgetUsageCenter}>
        <Text style={styles.budgetUsagePercent}>
          {percent === null ? '—' : `${percent}%`}
        </Text>
        <Text style={styles.budgetUsageLabel}>left</Text>
      </View>
    </View>
  );
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function EmptyState({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Ionicons name="receipt-outline" size={26} color={theme.textSecondary} />
      <Text style={{ color: theme.textSecondary, marginTop: 8, fontSize: 13, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, gap: 14 },
  upcomingToastWrap: { position: 'absolute', left: 16, right: 16, zIndex: 30 },
  upcomingToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  upcomingToastIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  upcomingToastCopy: { flex: 1, gap: 1 },
  upcomingToastTitle: { fontSize: 13, fontWeight: '700' },
  upcomingToastBody: { fontSize: 12 },
  header: { gap: 10 },
  headerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandLogo: { width: 40, height: 40, borderRadius: 12 },
  appName: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  greetingWrap: { gap: 2 },
  greeting: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  subGreeting: { fontSize: 13 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 40, height: 40, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  notificationBadge: { position: 'absolute', top: 2, right: 2, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  notificationBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700' },
  balanceCard: { borderRadius: 20, padding: 18, minHeight: 118, justifyContent: 'center', gap: 10 },
  balanceContentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  balanceTextCol: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' },
  balanceLabel: { color: '#D1FAE5', fontSize: 11, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  balance: { flexShrink: 1, minWidth: 0, color: '#FFFFFF', fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  balanceMeta: { color: '#D1FAE5', opacity: 0.85, fontSize: 11.5, fontWeight: '500' },
  balanceBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.22)',
  },
  balanceBreakdownSingle: {
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.22)',
  },
  breakdownSingleText: { color: '#D1FAE5', opacity: 0.9, fontSize: 12, fontWeight: '500' },
  breakdownItem: { width: '47%', gap: 2 },
  breakdownLabel: { color: '#D1FAE5', opacity: 0.8, fontSize: 11, fontWeight: '500' },
  breakdownValue: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  balanceActionCol: { alignItems: 'center', justifyContent: 'center' },
  calculatorButton: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  budgetUsageRing: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  budgetUsageCenter: { alignItems: 'center', justifyContent: 'center' },
  budgetUsagePercent: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  budgetUsageLabel: { color: '#D1FAE5', fontSize: 9, fontWeight: '700', letterSpacing: 0.3, marginTop: -1 },
  listCard: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  summaryRow: { flexDirection: 'row', gap: 12 },
  summaryCard: { flex: 1, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 13, minHeight: 76, justifyContent: 'center', gap: 8 },
  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  summaryIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  summaryAmount: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  lowCashCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  lowCashIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lowCashCopy: { flex: 1, gap: 2 },
  lowCashTitle: { fontSize: 13, fontWeight: '700' },
  lowCashText: { fontSize: 12, lineHeight: 17 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  transactionItem: { flex: 1, minWidth: 0 },
  deleteButton: { width: 36, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  loader: { padding: 24 },
  empty: { borderRadius: 16, minHeight: 100, justifyContent: 'center', alignItems: 'center', padding: 18, borderWidth: StyleSheet.hairlineWidth },
  offlineNote: { textAlign: 'center', fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
