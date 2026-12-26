import React, { useMemo } from 'react';
import { useWindowSize } from '@uidotdev/usehooks';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from 'recharts';

import {
  CHART_INK,
  CHART_GRID,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_TOOLTIP_STYLE,
  yearColor,
  rankKeywords,
  keywordColor,
} from './Constants';
import type { Paper } from './papers';

// Fixed height (same for every mode, so toggling doesn't make the page jump)
// and the same margins as the other dashboard charts. A golden-ratio aspect
// made this chart ~720px tall on desktop, dwarfing the sections around it.
const BREAKDOWN_HEIGHT = 380;
const BAR_CHART_MARGIN = { top: 8, right: 8, left: -24, bottom: 0 };
const BAR_CHART_X_PADDING = { left: 0, right: 20 };

// Same recessive axis/grid/tooltip styling as the other stats charts
// (cumulative growth, keyword trends), so all sections read as one.
const GRID_PROPS = { strokeDasharray: '3 3', vertical: false, stroke: CHART_GRID };
const TICK = { fill: CHART_INK, fontSize: 12 };
const Y_AXIS_PROPS = { allowDecimals: false, tickLine: false, axisLine: false, tick: TICK };
// All three modes colour their bars from YEAR_COLORS, the palette of the
// paper map, so the stats sections share one look: one colour per
// bar (or per year in the venue stacks), rounded tops on single bars. No
// maxBarSize: bars fill their band, so they stay wide when a search leaves only
// a few categories.
const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];

// Venues with fewer papers than this share one "Other" bar, as in the README
// plot (same constant in scripts/json_to_md.py). The inventory has over 100
// venues, and with one label each they overlap until none is readable.
const MIN_PAPERS_PER_VENUE_BAR = 3;
// Up to this many venues, the labels fit even on the narrowest screen that shows
// them all (see xInterval below), so each venue keeps its own bar. Otherwise a
// search with few results would put almost everything into "Other".
const MAX_VENUES_WITHOUT_GROUPING = 30;
const OTHER = 'Other';

type VenueRow = { venue: string } & Record<string, number | string>;
type PlotData = {
  venueRows: VenueRow[];
  groupedVenues: number; // how many venues the "Other" bar stands for
  years: string[];
  yearCount: { year: string; count: number }[];
  keywordCount: { keyword: string; count: number }[];
};

type StatsPlotProps = {
  suggestions?: Paper[];
  mode?: 'year' | 'venue' | 'keyword';
};

export default function StatsPlot({ suggestions = [], mode = 'keyword' }: StatsPlotProps) {
  // Only the current mode's data: the Stats page mounts one StatsPlot per mode,
  // so computing every mode in each of them would triple the work.
  const { venueRows, groupedVenues, years, yearCount, keywordCount } = useMemo((): PlotData => {
    const empty: PlotData = {
      venueRows: [],
      groupedVenues: 0,
      years: [],
      yearCount: [],
      keywordCount: [],
    };

    if (mode === 'keyword') {
      // shared ranking, so each bar's colour matches the keyword's trend line
      return { ...empty, keywordCount: rankKeywords(suggestions) };
    }

    if (mode === 'year') {
      // Papers per publication year, from DATE alone (a paper without a venue
      // still counts; one without a date is skipped instead of crashing).
      const counts: Record<string, number> = {};
      suggestions.forEach((item) => {
        const year = (item.DATE || '').slice(0, 4);
        if (year) counts[year] = (counts[year] || 0) + 1;
      });
      return {
        ...empty,
        yearCount: Object.entries(counts)
          .sort((a, b) => Number(a[0]) - Number(b[0]))
          .map(([year, count]) => ({ year, count })),
      };
    }

    // venue: papers per venue, stacked by the venue's year. The totals come
    // first, because they decide which venues get their own bar.
    const totals: Record<string, number> = {};
    suggestions.forEach((item) => {
      const venue = (item.VENUE || '').slice(0, -2);
      if (venue) totals[venue] = (totals[venue] || 0) + 1;
    });
    const venues = Object.keys(totals);
    const rareVenues = new Set(
      venues.length > MAX_VENUES_WITHOUT_GROUPING
        ? venues.filter((venue) => totals[venue] < MIN_PAPERS_PER_VENUE_BAR)
        : []
    );

    const yearsSet = new Set<string>();
    const venueMap: Record<string, VenueRow> = {};
    suggestions.forEach((item) => {
      const venueWithYear = item.VENUE || '';
      if (!venueWithYear) return;
      const fullVenue = venueWithYear.slice(0, -2);
      const venue = rareVenues.has(fullVenue) ? OTHER : fullVenue;
      const year = '20' + venueWithYear.slice(-2);
      yearsSet.add(year);
      const row = (venueMap[venue] ??= { venue });
      row[year] = ((row[year] as number) || 0) + 1;
    });
    return {
      ...empty,
      // "Other" is not a venue, so it goes last instead of into the alphabet.
      venueRows: Object.values(venueMap).sort(
        (a, b) =>
          Number(a.venue === OTHER) - Number(b.venue === OTHER) || a.venue.localeCompare(b.venue)
      ),
      groupedVenues: rareVenues.size,
      years: [...yearsSet].sort((a, b) => Number(a) - Number(b)),
    };
  }, [suggestions, mode]);

  const size = useWindowSize();
  // Show every category label when there is room; on narrow screens let
  // recharts thin them out.
  const xInterval = (size.width ?? 0) >= 789 ? { interval: 0 } : {};

  if (!suggestions.length) {
    return <div></div>;
  }

  if (mode === 'venue') {
    return (
      <>
        <ResponsiveContainer width="100%" height={BREAKDOWN_HEIGHT}>
          <BarChart data={venueRows} margin={BAR_CHART_MARGIN}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis
              dataKey="venue"
              {...xInterval}
              angle={-45}
              textAnchor="end"
              height={70}
              padding={BAR_CHART_X_PADDING}
              tickLine={false}
              axisLine={{ stroke: CHART_AXIS }}
              tick={TICK}
            />
            <YAxis {...Y_AXIS_PROPS} />
            <Tooltip
              cursor={{ fill: CHART_CURSOR }}
              labelFormatter={(venue) =>
                venue === OTHER ? `${OTHER} (${groupedVenues} venues)` : venue
              }
              {...CHART_TOOLTIP_STYLE}
            />
            {years.map((year) => (
              <Bar key={year} dataKey={year} stackId="a" fill={yearColor(Number(year))} />
            ))}
          </BarChart>
        </ResponsiveContainer>
        {/* Below the chart, not only in the tooltip: touch screens have no hover. */}
        {groupedVenues > 0 && (
          <div className="stat-tile-label text-center">
            {OTHER}: {groupedVenues} venues with 1–{MIN_PAPERS_PER_VENUE_BAR - 1} papers each
          </div>
        )}
      </>
    );
  }

  if (mode === 'keyword') {
    return (
      <ResponsiveContainer width="100%" height={BREAKDOWN_HEIGHT}>
        <BarChart data={keywordCount} margin={BAR_CHART_MARGIN}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis
            dataKey="keyword"
            {...xInterval}
            angle={-45}
            textAnchor="end"
            height={100} // a bit more room for longer keywords
            padding={BAR_CHART_X_PADDING}
            tickLine={false}
            axisLine={{ stroke: CHART_AXIS }}
            tick={TICK}
          />
          <YAxis {...Y_AXIS_PROPS} />
          <Tooltip cursor={{ fill: CHART_CURSOR }} {...CHART_TOOLTIP_STYLE} />
          <Bar dataKey="count" name="Papers" radius={BAR_RADIUS}>
            {keywordCount.map((entry, rank) => (
              <Cell key={entry.keyword} fill={keywordColor(rank)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (mode === 'year') {
    return (
      <ResponsiveContainer width="100%" height={BREAKDOWN_HEIGHT}>
        <BarChart data={yearCount} margin={BAR_CHART_MARGIN}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis
            dataKey="year"
            padding={BAR_CHART_X_PADDING}
            tickLine={false}
            axisLine={{ stroke: CHART_AXIS }}
            tick={TICK}
          />
          <YAxis {...Y_AXIS_PROPS} />
          <Tooltip cursor={{ fill: CHART_CURSOR }} {...CHART_TOOLTIP_STYLE} />
          <Bar dataKey="count" name="Papers" radius={BAR_RADIUS}>
            {yearCount.map((entry) => (
              <Cell key={entry.year} fill={yearColor(Number(entry.year))} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // fallback
  return null;
}
