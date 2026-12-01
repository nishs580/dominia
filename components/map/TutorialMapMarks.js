// TutorialMapMarks — the core-loop card's marks on real parcels of the live
// map (plan 2026-11-30-001 U4; R2–R5, R8). MapScreen picks the parcels
// (lib/tutorialMapMarks nextTutorialSelection) and mounts this as a MapView
// child, outside the territories ShapeSource, after the territory layers so
// the marks draw on top. Every layer here owns its source.
//
//   howToStart    no fill, dashed grey edge on each open parcel; "TERRITORY A"
//                 label (grey border) with steps and time limit
//   claiming      blank parcel, dashed grey edge, the looping green trace
//   attackDefend  red fill + dashed red edge + ATTACK; your green fill +
//                 dashed red edge (yours under attack) + DEFEND
//   endGoal       dashed grey edges; parcels fill your green one by one
//
// Figma Artifact Page (257:2), section 3: a fill inside an edge and nothing
// else — no glow, seam or pulse. Colours from lib/territoryPalette.
//   territories   nothing (the card is about territories in general)
//
// Reduce Motion: each layer shows its own resting frame.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { useTranslation } from 'react-i18next';
import PerimeterTraceLayer from './PerimeterTraceLayer';
import CaptureFillLayer from './CaptureFillLayer';
import { startLabelStats } from '../../lib/tutorialMapMarks';
import { colors, fonts } from '../../lib/theme';
import { CONTESTED_DASH, TERRITORY_PALETTE } from '../../lib/territoryPalette';

function lngLat(c) {
  return [c.lng, c.lat];
}

// One parcel: an optional fill under a dashed edge (each owns its source).
function DashedParcel({ id, geometry, edge, fill = null, fillOpacity = 0.16 }) {
  return (
    <MapboxGL.ShapeSource id={`${id}-src`} shape={{ type: 'Feature', properties: {}, geometry }}>
      {fill ? (
        <MapboxGL.FillLayer key={`${id}-fill`} id={`${id}-fill`} style={{ fillColor: fill, fillOpacity, fillEmissiveStrength: 1.0 }} />
      ) : null}
      <MapboxGL.LineLayer
        key={`${id}-edge`}
        id={`${id}-edge`}
        style={{
          lineColor: edge,
          lineWidth: CONTESTED_DASH.width,
          lineDasharray: [...CONTESTED_DASH.dash],
          lineOpacity: 1,
          lineJoin: 'round',
          lineEmissiveStrength: 1.0,
        }}
      />
    </MapboxGL.ShapeSource>
  );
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
            <DashedParcel
              key={`start-${p.id}`}
              id={`tutorial-start-${p.label ?? p.id}`}
              geometry={p.geometry}
              edge={TERRITORY_PALETTE.openOutline}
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
          <DashedParcel id="tutorial-claim" geometry={p.geometry} edge={TERRITORY_PALETTE.openOutline} />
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
            <DashedParcel id="tutorial-attack" geometry={attack.geometry} fill={TERRITORY_PALETTE.enemy} edge={CONTESTED_DASH.colour} />
          ) : null}
          {defend ? (
            <DashedParcel id="tutorial-defend" geometry={defend.geometry} fill={TERRITORY_PALETTE.yours} edge={CONTESTED_DASH.colour} />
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
        <>
          {parcels.map((p) => (
            <DashedParcel key={`goal-${p.id}`} id={`tutorial-goal-${p.id}`} geometry={p.geometry} edge={TERRITORY_PALETTE.openOutline} />
          ))}
          <CaptureFillLayer
            loop
            parcels={parcels.map((p) => ({ id: p.id, geometry: p.geometry }))}
            idPrefix="tutorial-capture"
          />
        </>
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
    borderWidth: 1,
    borderColor: TERRITORY_PALETTE.openOutline,
    borderRadius: 2,
  },
  startTitle: {
    fontFamily: fonts.display,
    fontSize: 13,
    lineHeight: 16,
    color: '#FDFDFD',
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
