import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import i18n from '../i18n';
import { recordRenderError } from '../lib/crashReporting';

const INK = '#0E1014';
const BONE = '#F2EEE6';
const SLATE2 = '#8B8F98';
const CLAIM = '#B63B1F'; // Claim Red darkened for AA contrast under Bone button text
const HAIRLINE_STRONG = 'rgba(242,238,230,0.16)';

// Last line of defence for render errors. Without it, an exception thrown while
// rendering unmounts the whole tree (blank screen in release) and never reaches
// Crashlytics' global handler, because React catches it first. Here it is
// recorded as a non-fatal with the component stack, and the player gets a way
// back in: restarting remounts the tree from AuthGate, which reloads state from
// the backend.
export default class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.onRestart = this.onRestart.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    recordRenderError(error, errorInfo?.componentStack);
  }

  onRestart() {
    this.setState({ hasError: false });
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    // A class component cannot use the safe-area hook, and the app's
    // SafeAreaProvider sits inside this boundary (it may be what failed).
    // SafeAreaView is a native view that reads insets without a provider.
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: INK, paddingHorizontal: 18, paddingVertical: 16 }}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text style={{ fontFamily: 'GeistMono_400Regular', fontSize: 11, letterSpacing: 1.6, color: SLATE2, textTransform: 'uppercase', marginBottom: 8 }}>
            {i18n.t('errorBoundary.label')}
          </Text>
          <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: 'Archivo_900Black', fontSize: 32, color: BONE, textTransform: 'uppercase', letterSpacing: 0.7, lineHeight: 36 }}>
            {i18n.t('errorBoundary.title')}
          </Text>
          <View style={{ height: 0.5, backgroundColor: HAIRLINE_STRONG, marginTop: 18, marginBottom: 18 }} />
          <Text style={{ fontFamily: 'InstrumentSans_400Regular', fontSize: 14, color: BONE, lineHeight: 22, marginBottom: 8 }}>
            {i18n.t('errorBoundary.body1')}
          </Text>
          <Text style={{ fontFamily: 'InstrumentSans_400Regular', fontSize: 14, color: SLATE2, lineHeight: 22 }}>
            {i18n.t('errorBoundary.body2')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={this.onRestart}
          style={({ pressed }) => [
            { backgroundColor: CLAIM, paddingVertical: 14, minHeight: 48, width: '100%', alignItems: 'center', justifyContent: 'center' },
            pressed && { opacity: 0.9 },
          ]}
        >
          <Text style={{ fontFamily: 'GeistMono_500Medium', fontSize: 14, letterSpacing: 2.4, color: BONE, textTransform: 'uppercase' }}>
            {i18n.t('errorBoundary.restart')}
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }
}
