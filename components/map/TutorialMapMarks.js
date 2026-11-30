// TutorialMapMarks — the core-loop card's marks on real parcels of the live
// map (plan 2026-11-30-001 U4; R2–R5, R8). MapScreen picks the parcels
// (lib/tutorialMapMarks nextTutorialSelection) and mounts this as a MapView
// child, outside the territories ShapeSource, after the territory layers so
// the marks draw on top. Every layer here owns its source.
//
//   howToStart    green rim + pulse on each open parcel (the selected-open
//                 treatment), "TERRITORY A" label with steps and time limit
//   claiming      the open parcel stays blank under the looping green trace
//   attackDefend  red pulse + ATTACK, ally-blue pulse + DEFEND
//   endGoal       parcels filling ally blue (becoming yours) one by one
//
// Colours follow lib/territoryPalette (post-review): open ground blank with a
// green edge when singled out, your / ally ground blue, enemy red.
//   territories   nothing (the card is about territories in general)
//
// Reduce Motion: each layer shows its own resting frame.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { useTranslation } from 'react-i18next';
import ParcelPulseLayer from './ParcelPulseLayer';
import PerimeterTraceLayer from './PerimeterTraceLayer';
import CaptureFillLayer from './CaptureFillLayer';
import { startLabelStats } from '../../lib/tutorialMapMarks';
import { colors, fonts } from '../../lib/theme';
import { TERRITORY_PALETTE, openOutline } from '../../lib/territoryPalette';

function lngLat(c) {
  return [c.lng, c.lat];
}

function StartLabel({ parcel }) {
  const { t } = useTranslation();
  const s = startLabelStats(parcel.properties);
  const walk = s.stepsText
    ? t('tutorialMap.walkSteps', { defaultValue: 'Walk {{steps}} steps to claim it', steps: s.stepsText })
    : t('tutorialMap.walkDistance', { defaultValue: 'Walk {{distance}} m to claim it', distance: s.distanceText });
  return (
    <View pointerEvents="none" style={styles.startLabel}>
      <Text style={styles.startTitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t('tutorialMap.territory', { defaultValue: 'TERRITORY {{label}}', label: parcel.label ?? '' })}
      </Text>
      <Text style={styles.startLine} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {walk}
      </Text>
      <Text style={styles.startLine} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {t('tutorialMap.timeLimit', { defaultValue: 'Complete the challenge in {{minutes}} min', minutes: s.minutes })}
      </Text>
    </View>
  );
}

function RoleLabel({ text, color }) {
  return (
    <View pointerEvents="none" style={[styles.roleLabel, { borderColor: color }]}>
      <Text style={[styles.roleText, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {text}
      </Text>
    </View>
  );
}

/**
 * @param {object} props
 * @param {{ cardId: string, parcels: Array }|null} props.selection
 */
export default function TutorialMapMarks({ selection }) {
  const { t } = useTranslation();
  const parcels = selection?.parcels ?? [];
  if (!selection || parcels.length === 0) return null;

  switch (selection.cardId) {
    case 'howToStart':
      return (
        <>
          {parcels.map((p) => (
            <ParcelPulseLayer
              key={`start-${p.id}`}
              idPrefix={`tutorial-start-${p.label ?? p.id}`}
              color={openOutline(true)}
              geometry={p.geometry}
            />
          ))}
          {parcels.map((p) => (
            <MapboxGL.MarkerView key={`start-label-${p.id}`} coordinate={lngLat(p.centroid)} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
              <StartLabel parcel={p} />
            </MapboxGL.MarkerView>
          ))}
        </>
      );

    case 'claiming': {
      const p = parcels[0];
      return (
        <>
          <PerimeterTraceLayer loop blink geometry={p.geometry} idPrefix="tutorial-trace" />
        </>
      );
    }

    case 'attackDefend': {
      const attack = parcels.find((p) => p.role === 'attack');
      const defend = parcels.find((p) => p.role === 'defend');
      return (
        <>
          {attack ? (
            <ParcelPulseLayer idPrefix="tutorial-attack" color={colors.enemy} geometry={attack.geometry} />
          ) : null}
          {defend ? (
            <ParcelPulseLayer idPrefix="tutorial-defend" color={TERRITORY_PALETTE.yours} geometry={defend.geometry} />
          ) : null}
          {attack ? (
            <MapboxGL.MarkerView coordinate={lngLat(attack.centroid)} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
              <RoleLabel text={t('tutorialMap.attack', { defaultValue: 'ATTACK' })} color={colors.enemy} />
            </MapboxGL.MarkerView>
          ) : null}
          {defend ? (
            <MapboxGL.MarkerView coordinate={lngLat(defend.centroid)} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
              <RoleLabel text={t('tutorialMap.defend', { defaultValue: 'DEFEND' })} color={TERRITORY_PALETTE.yours} />
            </MapboxGL.MarkerView>
          ) : null}
        </>
      );
    }

    case 'endGoal':
      return (
        <CaptureFillLayer
          loop
          parcels={parcels.map((p) => ({ id: p.id, geometry: p.geometry }))}
          idPrefix="tutorial-capture"
        />
      );

    default:
      return null;
  }
}

const styles = StyleSheet.create({
  startLabel: {
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(1,4,15,0.72)',
    borderRadius: 2,
  },
  startTitle: {
    fontFamily: fonts.display,
    fontSize: 13,
    lineHeight: 16,
    color: colors.lime,
    textTransform: 'uppercase',
  },
  startLine: { fontFamily: fonts.body, fontSize: 10, lineHeight: 13, color: '#FDFDFD' },
  roleLabel: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: 2,
    backgroundColor: 'rgba(1,4,15,0.72)',
  },
  roleText: { fontFamily: fonts.display, fontSize: 13, lineHeight: 16, textTransform: 'uppercase' },
});
