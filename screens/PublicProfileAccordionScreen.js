// Screen: PublicProfileAccordionScreen — another player's profile in the Figma
// profile language (plan 2026-11-30-002 U3). Figma (Dominia-Temp 142:26–144:28)
// designs only the player's own profile; this borrows its header (slanted
// avatar, USERNAME, alliance line) and accordions, read-only: Territories and
// Statistics. No Edit Profile, resources or settings — those are self-only.
//
// The legacy Commander layout (screens/PublicProfileScreen.js) stays behind
// the `power_rank` flag; App.js picks between the two (PublicProfileRoute).

import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Accordion from '../components/Accordion';
import AllianceEmblem from '../components/AllianceEmblem';
import SlantAvatar from '../components/SlantAvatar';
import { BarsGlyph, FlagGlyph, MapGlyph } from '../components/ProfileGlyphs';
import { BackHeader } from '../components/ui';
import { supabase } from '../lib/supabase';
import { avatarSource } from '../lib/avatar';
import { padCount } from '../lib/profile';
import { publicProfileView } from '../lib/publicProfile';
import { colors, fonts } from '../lib/theme';

function Divider() {
  return <View style={styles.divider} />;
}

function StatRow({ label, value }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Message({ text, onRetry, retryLabel }) {
  return (
    <View style={styles.message}>
      <Text style={styles.messageText}>{text}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
          hitSlop={8}
          style={({ pressed }) => [styles.retry, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.retryText}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function PublicProfileAccordionScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const playerId = route.params?.playerId ?? null;
  const seedUsername = route.params?.username ?? null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [player, setPlayer] = useState(null);
  const [territories, setTerritories] = useState([]);
  const [territoriesError, setTerritoriesError] = useState(false);
  const [alliance, setAlliance] = useState(null);
  const [sections, setSections] = useState({ territories: false, statistics: false });

  const load = useCallback(async (isCancelled = () => false) => {
    if (!playerId) {
      setError(t('publicProfile.errNoPlayer'));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const { data: row, error: playerError } = await supabase
      .from('players')
      .select('id, username, xp, alliance_id, current_streak, avatar_url')
      .eq('id', playerId)
      .maybeSingle();
    if (isCancelled()) return;
    if (playerError || !row) {
      setError(playerError ? t('publicProfile.errCouldNotLoad') : t('publicProfile.errNoPlayer'));
      setPlayer(null);
      setLoading(false);
      return;
    }
    const [allianceRes, terrRes] = await Promise.all([
      row.alliance_id
        ? supabase.from('alliances').select('name, short_name, emblem').eq('id', row.alliance_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('territories').select('id, territory_name, tier').eq('owner_id', row.id),
    ]);
    if (isCancelled()) return;
    setPlayer(row);
    setAlliance(allianceRes.data ?? null);
    setTerritoriesError(Boolean(terrRes.error));
    setTerritories(terrRes.error ? [] : terrRes.data ?? []);
    setLoading(false);
  }, [playerId, t]);

  useEffect(() => {
    let cancelled = false;
    load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  const header = (
    <BackHeader
      label={t('profileAccordion.title', { defaultValue: 'Profile' })}
      onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      accessibilityLabel={t('common.back', { defaultValue: 'Back' })}
      bordered
    />
  );

  if (loading) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.center}>
          <ActivityIndicator color={colors.bone} />
        </View>
      </View>
    );
  }

  const retryLabel = t('common.retry');
  if (error) {
    return (
      <View style={styles.screen}>
        {header}
        <Message text={error} onRetry={() => load()} retryLabel={retryLabel} />
      </View>
    );
  }

  const view = publicProfileView({ player, territories });
  const username = view.username ?? seedUsername ?? '—';
  const avatar = avatarSource(player, 64);
  const allianceLine = alliance?.name
    ? `${alliance.name}${alliance.short_name ? ` [${alliance.short_name}]` : ''}`
    : null;
  const territoryCount = territoriesError ? null : padCount(view.territories.length);
  const toggle = (key) => setSections((s) => ({ ...s, [key]: !s[key] }));

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={styles.identity}>
          <SlantAvatar
            uri={avatar.kind === 'photo' ? avatar.uri : null}
            height={64}
            accessibilityLabel={t('publicProfile.photoA11y', { defaultValue: "{{name}}'s profile photo", name: username })}
          />
          <View style={styles.identityText}>
            <Text style={styles.username} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
              {username}
            </Text>
            <View style={styles.allianceRow}>
              <Text style={styles.levelText} maxFontSizeMultiplier={1.3}>
                {t('profileAccordion.levelChip', { defaultValue: 'LVL {{level}}', level: view.level })}
              </Text>
              <Text style={styles.allianceText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {allianceLine ?? t('profileAccordion.noAlliance', { defaultValue: 'No alliance' })}
              </Text>
              {allianceLine ? (
                <AllianceEmblem emblem={alliance?.emblem ?? null} size={14} glyph="#9D9D9D" shield="#9D9D9D" field="none" />
              ) : null}
            </View>
          </View>
        </View>
        <View style={styles.identityRule} />

        <Accordion
          title={t('publicProfile.territories', { defaultValue: 'Territories' })}
          icon={<MapGlyph />}
          meta={territoryCount}
          expanded={sections.territories}
          onToggle={() => toggle('territories')}
          testID="public-profile-territories"
        >
          {territoriesError ? (
            <Message text={t('profile.errCouldNotLoadTerritories')} onRetry={() => load()} retryLabel={retryLabel} />
          ) : view.territories.length === 0 ? (
            <Message text={t('publicProfile.noTerritories', { defaultValue: 'No territories held yet.' })} />
          ) : (
            view.territories.map((row, index) => (
              <React.Fragment key={row.key}>
                {index > 0 ? <Divider /> : null}
                <View style={styles.terrRow} accessible accessibilityLabel={[row.name ?? t('common.territoryFallback'), row.tier].filter(Boolean).join(', ')}>
                  <View style={styles.flagTile}>
                    <FlagGlyph />
                  </View>
                  <Text style={styles.terrName} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                    {row.name ?? t('common.territoryFallback')}
                  </Text>
                  {row.tier ? <Text style={styles.terrTier} maxFontSizeMultiplier={1.3}>{row.tier}</Text> : null}
                </View>
              </React.Fragment>
            ))
          )}
        </Accordion>

        <Accordion
          title={t('profileAccordion.statistics', { defaultValue: 'Statistics' })}
          icon={<BarsGlyph />}
          expanded={sections.statistics}
          onToggle={() => toggle('statistics')}
          testID="public-profile-statistics"
        >
          <StatRow label={t('publicProfile.statLevel', { defaultValue: 'Level' })} value={String(view.stats.level)} />
          <Divider />
          <StatRow label={t('publicProfile.statXp', { defaultValue: 'Siege XP' })} value={view.stats.xp.toLocaleString()} />
          <Divider />
          <StatRow
            label={t('publicProfile.statTerritories', { defaultValue: 'Territories held' })}
            value={territoriesError ? '—' : String(view.stats.territoriesHeld)}
          />
          <Divider />
          <StatRow
            label={t('publicProfile.statStreak', { defaultValue: 'Current streak' })}
            value={t('publicProfile.statStreakDays', { defaultValue: '{{count}} days', count: view.stats.currentStreak })}
          />
        </Accordion>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  identityText: { flex: 1 },
  username: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, textTransform: 'uppercase', color: colors.white },
  allianceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  levelText: { fontFamily: fonts.monoMedium, fontSize: 11, letterSpacing: 0.8, color: colors.lime },
  allianceText: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13, color: colors.muted2 },
  identityRule: { height: 1, marginHorizontal: 16, marginBottom: 16, backgroundColor: colors.hairlineStrong },
  terrRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, gap: 12 },
  flagTile: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(132,255,68,0.24)' },
  terrName: { flex: 1, fontFamily: fonts.displayBold, fontSize: 16, lineHeight: 20, color: colors.bone, textTransform: 'uppercase' },
  terrTier: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.2, color: colors.muted2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 6 },
  rowLabel: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.white },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.white },
  divider: { height: 1, backgroundColor: colors.hairlineStrong },
  message: { paddingVertical: 12, paddingHorizontal: 16, gap: 8 },
  messageText: { fontFamily: fonts.body, fontSize: 13, color: colors.slate2 },
  retry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
  },
  retryText: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: colors.bone },
});
