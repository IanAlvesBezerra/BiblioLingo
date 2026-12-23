import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppTheme } from '@/src/theme/palette';

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function parseLocalDateParts(ymd: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function formatDateObjYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

interface CalendarCell {
  key: string;
  day: number;
  ymd: string;
  inCurrentMonth: boolean;
  completed: boolean;
  frozen: boolean;
  isToday: boolean;
  isFuture: boolean;
}

interface WeekSegment {
  key: string;
  type: 'streak_run' | 'single';
  hasFreeze: boolean;
  cells: CalendarCell[];
}

interface ReadingCalendarCardProps {
  completedDates: string[];
  frozenDates?: string[];
  todayLocal: string;
  title?: string;
}

/**
 * Calendário de dias de Leitura:
 * - Título limpo acima da caixa do calendário
 * - Navegação `<  Mês Ano  >` no topo interno
 * - Sequências contínuas (e semanas inteiras) exibidas como barra arredondada única
 * - Dias protegidos por congelamento destacados em azul-gelo
 */
export function ReadingCalendarCard({
  completedDates,
  frozenDates = [],
  todayLocal,
  title = 'Calendário de dias de Leitura',
}: ReadingCalendarCardProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const todayParts = useMemo(() => parseLocalDateParts(todayLocal), [todayLocal]);
  const [viewYear, setViewYear] = useState(todayParts.year);
  const [viewMonth, setViewMonth] = useState(todayParts.month);

  const completedSet = useMemo(() => new Set(completedDates), [completedDates]);
  const frozenSet = useMemo(() => new Set(frozenDates), [frozenDates]);

  // Primeiro mês permitido: mês da primeira leitura registrada (ou mês atual se ainda não leu)
  const minYearMonth = useMemo(() => {
    const validCompleted = completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    if (validCompleted.length === 0) {
      return { year: todayParts.year, month: todayParts.month };
    }
    const first = parseLocalDateParts(validCompleted[0]);
    if (
      first.year > todayParts.year ||
      (first.year === todayParts.year && first.month > todayParts.month)
    ) {
      return { year: todayParts.year, month: todayParts.month };
    }
    return { year: first.year, month: first.month };
  }, [completedDates, todayParts.year, todayParts.month]);

  const isCurrentMonth =
    viewYear === todayParts.year && viewMonth === todayParts.month;
  const canGoPrev =
    viewYear > minYearMonth.year ||
    (viewYear === minYearMonth.year && viewMonth > minYearMonth.month);

  const weekRows = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const firstDayOfWeek = firstOfMonth.getDay(); // 0=Dom ... 6=Sáb
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalSlots = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

    const allCells: CalendarCell[] = [];
    for (let slot = 0; slot < totalSlots; slot += 1) {
      const dateObj = new Date(viewYear, viewMonth, 1 - firstDayOfWeek + slot);
      const ymd = formatDateObjYmd(dateObj);
      const inCurrentMonth =
        dateObj.getFullYear() === viewYear && dateObj.getMonth() === viewMonth;
      allCells.push({
        key: ymd,
        day: dateObj.getDate(),
        ymd,
        inCurrentMonth,
        completed: completedSet.has(ymd),
        frozen: !completedSet.has(ymd) && frozenSet.has(ymd),
        isToday: ymd === todayLocal,
        isFuture: ymd > todayLocal,
      });
    }

    const rows: WeekSegment[][] = [];

    for (let i = 0; i < allCells.length; i += 7) {
      const week = allCells.slice(i, i + 7);
      const segments: WeekSegment[] = [];

      let col = 0;
      while (col < 7) {
        const cell = week[col];
        const isActive = cell.completed || cell.frozen;

        if (!isActive) {
          segments.push({
            key: cell.key,
            type: 'single',
            hasFreeze: false,
            cells: [cell],
          });
          col += 1;
          continue;
        }

        // Agrupa dias contíguos (completos ou congelados) na mesma semana
        const run: CalendarCell[] = [];
        let cursor = col;
        while (cursor < 7 && (week[cursor].completed || week[cursor].frozen)) {
          run.push(week[cursor]);
          cursor += 1;
        }

        // Só destaca a barra se o trecho tiver ao menos 1 dia do mês exibido
        const touchesCurrentMonth = run.some((c) => c.inCurrentMonth);
        if (!touchesCurrentMonth) {
          for (const c of run) {
            segments.push({
              key: c.key,
              type: 'single',
              hasFreeze: false,
              cells: [c],
            });
          }
        } else {
          segments.push({
            key: `run-${run[0].key}-${run[run.length - 1].key}`,
            type: 'streak_run',
            hasFreeze: run.some((c) => c.frozen),
            cells: run,
          });
        }

        col = cursor;
      }

      rows.push(segments);
    }

    return rows;
  }, [viewYear, viewMonth, completedSet, frozenSet, todayLocal]);

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    playBubbleSound();
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (isCurrentMonth) return;
    playBubbleSound();
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const monthLabel = `${MONTH_NAMES_PT[viewMonth]} ${viewYear}`;

  const solidBarBg = palette.success;
  const solidBarBorder = theme.isDark ? palette.successShadow : palette.trailLineDone;
  const solidBarText = palette.successOn;

  const mutedRunBg = palette.successSoft;
  const mutedRunText = palette.success;

  const freezeCircleBg = palette.freeze;
  const freezeCircleBorder = palette.freezeSoft;
  const freezeCircleText = theme.isDark ? '#1A1512' : '#FBF8F2';

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.sectionTitle,
          { color: palette.text, fontFamily: theme.fonts.headingBold },
        ]}
      >
        {title}
      </Text>

      {/* Cabeçalho do mês: <   Dezembro 2026   > */}
      <View style={styles.monthHeader}>
        <Pressable
          onPress={handlePrevMonth}
          disabled={!canGoPrev}
          hitSlop={12}
          accessibilityLabel="Mês anterior"
          style={[styles.navBtn, { opacity: canGoPrev ? 1 : 0.3 }]}
        >
          <Text style={[styles.navArrow, { color: palette.textMuted }]}>‹</Text>
        </Pressable>

        <Text
          numberOfLines={1}
          style={[
            styles.monthTitle,
            { color: palette.text, fontFamily: theme.fonts.uiBold },
          ]}
        >
          {monthLabel}
        </Text>

        <Pressable
          onPress={handleNextMonth}
          disabled={isCurrentMonth}
          hitSlop={12}
          accessibilityLabel="Próximo mês"
          style={[styles.navBtn, { opacity: isCurrentMonth ? 0.3 : 1 }]}
        >
          <Text style={[styles.navArrow, { color: palette.textMuted }]}>›</Text>
        </Pressable>
      </View>

      {/* Cabeçalho dos dias da semana */}
      <View style={styles.weekRow}>
        {WEEKDAY_HEADERS.map((label) => (
          <View key={label} style={styles.daySlot}>
            <Text
              style={[
                styles.weekdayText,
                { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      {/* Semanas do mês */}
      <View style={styles.weeksContainer}>
        {weekRows.map((segments, rowIdx) => (
          <View key={`week-${rowIdx}`} style={styles.weekRow}>
            {segments.map((seg) => {
              if (seg.type === 'streak_run') {
                const isSolidPureStreak = !seg.hasFreeze;
                return (
                  <View
                    key={seg.key}
                    style={[
                      styles.runBar,
                      {
                        flex: seg.cells.length,
                        backgroundColor: isSolidPureStreak ? solidBarBg : mutedRunBg,
                        borderColor: isSolidPureStreak ? solidBarBorder : 'transparent',
                        borderWidth: isSolidPureStreak ? 1.5 : 0,
                      },
                    ]}
                  >
                    {seg.cells.map((cell) => {
                      if (cell.frozen && cell.inCurrentMonth) {
                        return (
                          <View key={cell.key} style={styles.daySlot}>
                            <View
                              style={[
                                styles.freezeCircle,
                                {
                                  backgroundColor: freezeCircleBg,
                                  borderColor: freezeCircleBorder,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.dayText,
                                  {
                                    color: freezeCircleText,
                                    fontFamily: theme.fonts.uiBold,
                                  },
                                ]}
                              >
                                {cell.day}
                              </Text>
                            </View>
                          </View>
                        );
                      }

                      return (
                        <View key={cell.key} style={styles.daySlot}>
                          {cell.inCurrentMonth && (
                            <Text
                              style={[
                                styles.dayText,
                                {
                                  color: isSolidPureStreak ? solidBarText : mutedRunText,
                                  fontFamily: theme.fonts.uiBold,
                                },
                              ]}
                            >
                              {cell.day}
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              }

              const cell = seg.cells[0];
              return (
                <View key={cell.key} style={styles.daySlot}>
                  {cell.inCurrentMonth && (
                    <View
                      style={[
                        styles.singleCellInner,
                        cell.isToday && {
                          backgroundColor: palette.surfaceMuted,
                          borderWidth: 1.5,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          {
                            color: cell.isToday ? palette.text : palette.textMuted,
                            opacity: cell.isToday ? 1 : cell.isFuture ? 0.45 : 0.72,
                            fontFamily: cell.isToday
                              ? theme.fonts.uiBold
                              : theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 16,
    gap: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  navBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrow: {
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 28,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  weeksContainer: {
    gap: 8,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  daySlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
  },
  weekdayText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  runBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 19,
  },
  singleCellInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freezeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
