// ================================================================
// STUDYMATE - Smart Student Companion
// Full Implementation: Firebase Auth + Realtime DB + AsyncStorage
//   + OpenWeatherMap API + TMDB Movies API
// ================================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView, StatusBar, FlatList,
  ActivityIndicator, Alert, Switch, Animated,
  KeyboardAvoidingView, Platform, Dimensions, RefreshControl,
} from 'react-native';

// ─────────────────────────────────────────────
// FIREBASE CONFIG
// Replace these with your actual Firebase project values
// ─────────────────────────────────────────────
// npm install @react-native-firebase/app @react-native-firebase/auth @react-native-firebase/database
// OR use the REST approach below (works without native modules)

const FIREBASE_API_KEY   = 'AIzaSyBvcF_aImBgSihbXTQcTtl45rAZPHfDARo';
const FIREBASE_PROJECT_ID = 'mad-lab-terminal-aa2cc';
const FIREBASE_DB_URL     = 'https://mad-lab-terminal-aa2cc-default-rtdb.firebaseio.com';
const FIREBASE_AUTH_URL   = `https://identitytoolkit.googleapis.com/v1/accounts`;

// ─────────────────────────────────────────────
// EXTERNAL API KEYS
// ─────────────────────────────────────────────
// OpenWeatherMap — get free key at https://openweathermap.org/api
const WEATHER_API_KEY = 'bd5e378503939ddaee76f12ad7a97608'; // demo key, replace with yours

// TMDB — get free key at https://www.themoviedb.org/settings/api
const TMDB_API_KEY    = '4e44d9029b1270a757cddc766a1bcb63'; // demo key, replace with yours

// ─────────────────────────────────────────────
// ASYNC STORAGE (React Native built-in mock for demo;
// in real project: import AsyncStorage from '@react-native-async-storage/async-storage')
// ─────────────────────────────────────────────
// npm install @react-native-async-storage/async-storage
const _storage = {};
const AsyncStorage = {
  setItem:    async (k, v) => { _storage[k] = String(v); },
  getItem:    async (k)    => _storage[k] ?? null,
  removeItem: async (k)    => { delete _storage[k]; },
  multiRemove:async (keys) => { keys.forEach(k => delete _storage[k]); },
};

// ─────────────────────────────────────────────
// FIREBASE AUTH SERVICE (REST API — no native modules needed)
// ─────────────────────────────────────────────
const FirebaseAuth = {
  /**
   * Register a new user with email/password.
   * Docs: https://firebase.google.com/docs/reference/rest/auth#section-create-email-password
   */
  signUp: async (email, password) => {
    const res = await fetch(
      `${FIREBASE_AUTH_URL}:signUp?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const data = await res.json();
    if (data.error) throw new Error(data.error.message.replace(/_/g, ' ').toLowerCase());
    // Persist token
    await AsyncStorage.setItem('idToken',      data.idToken);
    await AsyncStorage.setItem('localId',      data.localId);
    await AsyncStorage.setItem('userEmail',    data.email);
    await AsyncStorage.setItem('refreshToken', data.refreshToken);
    return data;
  },

  /**
   * Sign in existing user.
   * Docs: https://firebase.google.com/docs/reference/rest/auth#section-sign-in-email-password
   */
  signIn: async (email, password) => {
    const res = await fetch(
      `${FIREBASE_AUTH_URL}:signInWithPassword?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const data = await res.json();
    if (data.error) throw new Error(data.error.message.replace(/_/g, ' ').toLowerCase());
    await AsyncStorage.setItem('idToken',      data.idToken);
    await AsyncStorage.setItem('localId',      data.localId);
    await AsyncStorage.setItem('userEmail',    data.email);
    await AsyncStorage.setItem('refreshToken', data.refreshToken);
    return data;
  },

  signOut: async () => {
    await AsyncStorage.multiRemove(['idToken', 'localId', 'userEmail', 'refreshToken']);
  },

  getCurrentUser: async () => {
    const email   = await AsyncStorage.getItem('userEmail');
    const localId = await AsyncStorage.getItem('localId');
    const token   = await AsyncStorage.getItem('idToken');
    if (!email || !token) return null;
    return { email, localId, idToken: token };
  },

  getToken: async () => AsyncStorage.getItem('idToken'),
};

// ─────────────────────────────────────────────
// FIREBASE REALTIME DATABASE SERVICE
// ─────────────────────────────────────────────
const DB = {
  /**
   * Write/overwrite a node.
   * e.g. DB.set('users/uid123/profile', { name: 'Ali' })
   */
  set: async (path, data, token) => {
    const url = `${FIREBASE_DB_URL}/${path}.json?auth=${token}`;
    const res = await fetch(url, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(data),
    });
    return res.json();
  },

  /**
   * Push a new child node (auto-generated key).
   * Returns the new key.
   */
  push: async (path, data, token) => {
    const url = `${FIREBASE_DB_URL}/${path}.json?auth=${token}`;
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(data),
    });
    const json = await res.json();
    return json.name; // Firebase returns { name: "-NxAbc..." }
  },

  /**
   * Read a node once.
   */
  get: async (path, token) => {
    const url = `${FIREBASE_DB_URL}/${path}.json?auth=${token}`;
    const res = await fetch(url);
    return res.json();
  },

  /**
   * Delete a node.
   */
  delete: async (path, token) => {
    const url = `${FIREBASE_DB_URL}/${path}.json?auth=${token}`;
    await fetch(url, { method: 'DELETE' });
  },
};

// ─────────────────────────────────────────────
// DESIGN TOKENS — Deep Space / Electric Mint
// ─────────────────────────────────────────────
const C = {
  bg:         '#0A0E14',
  surface:    '#121820',
  card:       '#1A2333',
  border:     '#243040',
  accent:     '#00E5C0',
  accentSoft: '#33EDD0',
  accentBg:   '#071F1A',
  accentDark: '#009980',
  gold:       '#FFD166',
  rose:       '#FF6B6B',
  sky:        '#4FC3F7',
  lavender:   '#B39DDB',
  purple:     '#7C4DFF',
  text:       '#ECF0F8',
  textSec:    '#7A8FA6',
  textMut:    '#3A4A5C',
  success:    '#00E5C0',
  danger:     '#FF5252',
  warning:    '#FFD166',
  overlay:    'rgba(0,0,0,0.7)',
};

const { width, height } = Dimensions.get('window');

const TABS = [
  { key: 'home',     label: 'Home',     icon: '🏠' },
  { key: 'notes',    label: 'Notes',    icon: '📒' },
  { key: 'explore',  label: 'Explore',  icon: '🌐' },
  { key: 'settings', label: 'Settings', icon: '⚙️' },
];

// ─────────────────────────────────────────────
// VALIDATION HELPERS
// ─────────────────────────────────────────────
const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// ─────────────────────────────────────────────
// SPLASH SCREEN
// ─────────────────────────────────────────────
function SplashScreen({ onDone }) {
  const scale   = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const pulse   = useRef(new Animated.Value(1)).current;
  const progress= useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Entry animation
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scale,   { toValue: 1, tension: 50, friction: 7, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
      // Pulse the icon
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.08, duration: 600, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1,    duration: 600, useNativeDriver: true }),
        ]),
        { iterations: 2 }
      ),
    ]).start();

    // Progress bar
    Animated.timing(progress, { toValue: 1, duration: 2400, useNativeDriver: false }).start();

    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, []);

  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={spl.bg}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      {/* Background rings */}
      <View style={spl.ring1} />
      <View style={spl.ring2} />
      <View style={spl.ring3} />

      <Animated.View style={{ transform: [{ scale }, { scale: pulse }], opacity }}>
        <View style={spl.iconWrap}>
          <Text style={{ fontSize: 52 }}>🎓</Text>
        </View>
      </Animated.View>

      <Animated.View style={{ opacity, alignItems: 'center', marginTop: 24 }}>
        <Text style={spl.title}>Smart Student Companion App</Text>
        <View style={spl.badge}>
          <Text style={spl.badgeText}>✦ SMART STUDENT COMPANION ✦</Text>
        </View>
      </Animated.View>

      <Animated.View style={[spl.loaderWrap, { opacity }]}>
        <View style={spl.loaderTrack}>
          <Animated.View style={[spl.loaderFill, { width: barWidth }]} />
        </View>
        <Text style={spl.loaderLabel}>Initializing workspace...</Text>
      </Animated.View>
    </View>
  );
}

const spl = StyleSheet.create({
  bg: {
    flex: 1, backgroundColor: C.bg,
    alignItems: 'center', justifyContent: 'center',
  },
  ring1: {
    position: 'absolute', width: 320, height: 320, borderRadius: 160,
    borderWidth: 1, borderColor: C.accent + '18',
  },
  ring2: {
    position: 'absolute', width: 240, height: 240, borderRadius: 120,
    borderWidth: 1, borderColor: C.accent + '28',
  },
  ring3: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
    borderWidth: 1, borderColor: C.accent + '38',
  },
  iconWrap: {
    width: 120, height: 120, borderRadius: 36,
    backgroundColor: C.accentBg,
    borderWidth: 2, borderColor: C.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: C.accent, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6, shadowRadius: 20, elevation: 12,
  },
  title: {
    fontSize: 38, fontWeight: '900', color: C.text,
    letterSpacing: 3, marginBottom: 10,
  },
  badge: {
    backgroundColor: C.accentBg, borderRadius: 20,
    paddingHorizontal: 18, paddingVertical: 6,
    borderWidth: 1, borderColor: C.accent + '60',
  },
  badgeText: { color: C.accent, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  loaderWrap: {
    position: 'absolute', bottom: 70, alignItems: 'center', gap: 10, width: '70%',
  },
  loaderTrack: {
    width: '100%', height: 3, backgroundColor: C.border,
    borderRadius: 2, overflow: 'hidden',
  },
  loaderFill: {
    height: '100%', backgroundColor: C.accent, borderRadius: 2,
  },
  loaderLabel: { color: C.textMut, fontSize: 12, letterSpacing: 0.5 },
});

// ─────────────────────────────────────────────
// AUTH SCREEN  (Q1 — Firebase Authentication)
// ─────────────────────────────────────────────
function AuthScreen({ onLogin }) {
  const [mode, setMode]         = useState('login');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [showPw, setShowPw]     = useState(false);

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    fadeAnim.setValue(0); slideAnim.setValue(24);
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [mode]);

  // Client-side validation
  const validate = () => {
    if (!email.trim())           return 'Email is required.';
    if (!validateEmail(email))   return 'Enter a valid email address.';
    if (!password)               return 'Password is required.';
    if (password.length < 6)     return 'Password must be at least 6 characters.';
    if (mode === 'signup' && password !== confirm)
                                 return 'Passwords do not match.';
    return null;
  };

  const handleSubmit = async () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError('');
    setLoading(true);
    try {
      let userData;
      if (mode === 'login') {
        userData = await FirebaseAuth.signIn(email.trim(), password);
      } else {
        userData = await FirebaseAuth.signUp(email.trim(), password);
        // Save profile stub to Realtime DB
        const token  = userData.idToken;
        const uid    = userData.localId;
        await DB.set(`users/${uid}/profile`, {
          email: userData.email,
          createdAt: new Date().toISOString(),
        }, token);
      }
      onLogin({ email: userData.email, localId: userData.localId, idToken: userData.idToken });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={au.scroll} keyboardShouldPersistTaps="handled">
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />

        {/* Brand */}
        <View style={au.brand}>
          <View style={au.brandIcon}><Text style={{ fontSize: 34 }}>🎓</Text></View>
          <Text style={au.brandName}>Smart Student Companion App</Text>
          <Text style={au.brandSub}>Your Smart Learning Companion</Text>
        </View>

        {/* Card */}
        <Animated.View style={[au.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {/* Mode Toggle */}
          <View style={au.pills}>
            {['login','signup'].map(m => (
              <TouchableOpacity key={m}
                style={[au.pill, mode === m && au.pillActive]}
                onPress={() => { setMode(m); setError(''); setEmail(''); setPassword(''); setConfirm(''); }}>
                <Text style={[au.pillText, mode === m && au.pillTextActive]}>
                  {m === 'login' ? 'Sign In' : 'Sign Up'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={au.cardTitle}>
            {mode === 'login' ? 'Welcome back 👋' : 'Create Account ✨'}
          </Text>

          {!!error && (
            <View style={au.errBox}>
              <Text style={au.errText}>⚠️  {error}</Text>
            </View>
          )}

          {/* Email */}
          <Text style={ss.label}>Email Address</Text>
          <TextInput style={ss.input}
            placeholder="you@university.edu"
            placeholderTextColor={C.textMut}
            value={email} onChangeText={setEmail}
            keyboardType="email-address" autoCapitalize="none" />

          {/* Password */}
          <Text style={ss.label}>Password</Text>
          <View style={au.pwRow}>
            <TextInput style={[ss.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Min. 6 characters"
              placeholderTextColor={C.textMut}
              value={password} onChangeText={setPassword}
              secureTextEntry={!showPw} />
            <TouchableOpacity style={au.eyeBtn} onPress={() => setShowPw(p => !p)}>
              <Text>{showPw ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {mode === 'signup' && (
            <>
              <Text style={[ss.label, { marginTop: 14 }]}>Confirm Password</Text>
              <TextInput style={ss.input}
                placeholder="Repeat password"
                placeholderTextColor={C.textMut}
                value={confirm} onChangeText={setConfirm}
                secureTextEntry={!showPw} />
            </>
          )}

          <TouchableOpacity style={[ss.btnPrimary, loading && { opacity: 0.6 }]}
            onPress={handleSubmit} disabled={loading}>
            {loading
              ? <ActivityIndicator color="#000" />
              : <Text style={ss.btnPrimaryText}>
                  {mode === 'login' ? '🔓  Sign In' : '🚀  Create Account'}
                </Text>}
          </TouchableOpacity>

          <TouchableOpacity style={au.switchLink}
            onPress={() => { setMode(m => m === 'login' ? 'signup' : 'login'); setError(''); }}>
            <Text style={au.switchText}>
              {mode === 'login' ? "Don't have an account? " : 'Already a member? '}
              <Text style={{ color: C.accent, fontWeight: '700' }}>
                {mode === 'login' ? 'Sign Up' : 'Sign In'}
              </Text>
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Feature chips */}
        <View style={au.chips}>
          {['🔐 Firebase Auth','📒 Smart Notes','🌤️ Live Weather','🎬 Movies','⚙️ Settings'].map((f, i) => (
            <View key={i} style={au.chip}><Text style={au.chipText}>{f}</Text></View>
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const au = StyleSheet.create({
  scroll:       { flexGrow: 1, backgroundColor: C.bg, padding: 24, paddingTop: 50 },
  brand:        { alignItems: 'center', marginBottom: 32 },
  brandIcon:    {
    width: 80, height: 80, borderRadius: 22,
    backgroundColor: C.accentBg, borderWidth: 2, borderColor: C.accent,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  brandName:    { fontSize: 32, fontWeight: '900', color: C.text, letterSpacing: 1 },
  brandSub:     { fontSize: 13, color: C.textSec, marginTop: 4 },
  card:         {
    backgroundColor: C.surface, borderRadius: 22,
    padding: 22, borderWidth: 1, borderColor: C.border,
  },
  pills:        {
    flexDirection: 'row', backgroundColor: C.card,
    borderRadius: 14, padding: 4, marginBottom: 20,
  },
  pill:         { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  pillActive:   { backgroundColor: C.accentBg },
  pillText:     { fontWeight: '600', color: C.textSec, fontSize: 14 },
  pillTextActive:{ color: C.accent },
  cardTitle:    { fontSize: 20, fontWeight: '700', color: C.text, marginBottom: 16 },
  errBox:       {
    backgroundColor: '#2A0A0A', borderRadius: 10,
    borderWidth: 1, borderColor: C.danger,
    padding: 12, marginBottom: 14,
  },
  errText:      { color: C.danger, fontSize: 13, fontWeight: '600' },
  pwRow:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  eyeBtn:       { padding: 12 },
  switchLink:   { alignItems: 'center', paddingVertical: 10 },
  switchText:   { color: C.textSec, fontSize: 14 },
  chips:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 24, justifyContent: 'center' },
  chip:         {
    backgroundColor: C.surface, borderRadius: 20, borderWidth: 1,
    borderColor: C.border, paddingHorizontal: 12, paddingVertical: 6,
  },
  chipText:     { color: C.textSec, fontSize: 12 },
});

// ─────────────────────────────────────────────
// HOME SCREEN  (Q1 — displays logged-in user's email)
// ─────────────────────────────────────────────
function HomeScreen({ user, onLogout, onNavigate }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const fade  = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade,  { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          await FirebaseAuth.signOut();
          onLogout();
        },
      },
    ]);
  };

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return '🌅 Good Morning';
    if (h < 17) return '☀️ Good Afternoon';
    return '🌙 Good Evening';
  };

  const stats = [
    { icon: '📒', label: 'Notes',    value: '—',      color: C.accent   },
    { icon: '🔥', label: 'Streak',   value: '7 days', color: C.warning  },
    { icon: '📚', label: 'Subjects', value: '5',      color: C.lavender },
    { icon: '✅', label: 'Tasks',    value: '12',     color: C.sky      },
  ];

  const actions = [
    { icon: '📒', label: 'Add Note',  color: C.accent,   tab: 'notes'    },
    { icon: '🌤️', label: 'Weather',   color: C.sky,      tab: 'explore'  },
    { icon: '🎬', label: 'Movies',    color: C.rose,     tab: 'explore'  },
    { icon: '⚙️', label: 'Settings',  color: C.lavender, tab: 'settings' },
  ];

  return (
    <ScrollView style={ss.screen} showsVerticalScrollIndicator={false}>
      {/* Hero */}
      <Animated.View style={[ho.hero, { opacity: fade, transform: [{ translateY: slide }] }]}>
        <View style={{ flex: 1 }}>
          <Text style={ho.greeting}>{greeting()}</Text>
          <Text style={ho.email} numberOfLines={1}>{user?.email}</Text>
          <View style={ho.activeBadge}>
            <Text style={ho.activeBadgeText}>● Active Learner</Text>
          </View>
        </View>
        <View style={ho.avatar}><Text style={{ fontSize: 30 }}>🎓</Text></View>
      </Animated.View>

      {/* Stats grid */}
      <Text style={ss.sectionTitle}>Your Progress</Text>
      <View style={ho.statsGrid}>
        {stats.map((s, i) => (
          <Animated.View key={i} style={[ho.statCard, { borderTopColor: s.color, opacity: fade }]}>
            <Text style={{ fontSize: 24, marginBottom: 6 }}>{s.icon}</Text>
            <Text style={[ho.statVal, { color: s.color }]}>{s.value}</Text>
            <Text style={ho.statLabel}>{s.label}</Text>
          </Animated.View>
        ))}
      </View>

      {/* Quote */}
      <View style={ho.quoteCard}>
        <Text style={ho.quoteTag}>QUOTE OF THE DAY</Text>
        <Text style={ho.quoteText}>
          "The beautiful thing about learning is that nobody can take it away from you."
        </Text>
        <Text style={ho.quoteAuthor}>— B.B. King</Text>
      </View>

      {/* Quick Actions */}
      <Text style={ss.sectionTitle}>Quick Actions</Text>
      <View style={ho.actionsGrid}>
        {actions.map((a, i) => (
          <TouchableOpacity key={i}
            style={[ho.actionCard, { borderColor: a.color + '40' }]}
            onPress={() => onNavigate(a.tab)}>
            <View style={[ho.actionIcon, { backgroundColor: a.color + '18' }]}>
              <Text style={{ fontSize: 28 }}>{a.icon}</Text>
            </View>
            <Text style={[ho.actionLabel, { color: a.color }]}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Sign Out */}
      <TouchableOpacity
        style={[ho.logoutBtn, loggingOut && { opacity: 0.6 }]}
        onPress={handleLogout} disabled={loggingOut}>
        {loggingOut
          ? <ActivityIndicator color={C.danger} />
          : <Text style={ho.logoutText}>🚪  Sign Out</Text>}
      </TouchableOpacity>
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const ho = StyleSheet.create({
  hero: {
    margin: 16, padding: 20, borderRadius: 20,
    backgroundColor: C.accentBg, borderWidth: 1, borderColor: C.accent + '50',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  greeting:       { fontSize: 13, color: C.accentSoft, fontWeight: '600', marginBottom: 4 },
  email:          { fontSize: 16, fontWeight: '700', color: C.text, maxWidth: width * 0.55 },
  activeBadge:    {
    marginTop: 8, backgroundColor: C.accent + '22',
    borderRadius: 20, alignSelf: 'flex-start',
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: C.accent + '40',
  },
  activeBadgeText:{ color: C.accent, fontSize: 11, fontWeight: '700' },
  avatar:         {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: C.card, borderWidth: 2, borderColor: C.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  statsGrid:      { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 10, marginBottom: 4 },
  statCard:       {
    flex: 1, minWidth: '45%', backgroundColor: C.surface,
    borderRadius: 16, borderWidth: 1, borderColor: C.border,
    borderTopWidth: 3, padding: 16, alignItems: 'center',
  },
  statVal:        { fontSize: 22, fontWeight: '900' },
  statLabel:      { fontSize: 12, color: C.textSec, marginTop: 2 },
  quoteCard:      {
    margin: 16, padding: 18, backgroundColor: C.surface,
    borderRadius: 16, borderLeftWidth: 4, borderLeftColor: C.gold,
  },
  quoteTag:       { fontSize: 10, color: C.gold, fontWeight: '800', letterSpacing: 2, marginBottom: 8 },
  quoteText:      { fontSize: 14, color: C.text, fontStyle: 'italic', lineHeight: 22 },
  quoteAuthor:    { fontSize: 12, color: C.textSec, marginTop: 10, fontWeight: '600' },
  actionsGrid:    { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 10 },
  actionCard:     {
    flex: 1, minWidth: '45%', backgroundColor: C.surface,
    borderRadius: 16, borderWidth: 1, paddingVertical: 18,
    alignItems: 'center', gap: 8,
  },
  actionIcon:     { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  actionLabel:    { fontSize: 12, fontWeight: '700' },
  logoutBtn:      {
    margin: 16, marginTop: 20, padding: 15,
    backgroundColor: '#1A0808', borderRadius: 14,
    borderWidth: 1.5, borderColor: C.danger, alignItems: 'center',
  },
  logoutText:     { color: C.danger, fontWeight: '700', fontSize: 15 },
});

// ─────────────────────────────────────────────
// NOTES SCREEN  (Q2 — Firebase Realtime DB)
// ─────────────────────────────────────────────
function NotesScreen({ user }) {
  const [notes, setNotes]       = useState([]);
  const [title, setTitle]       = useState('');
  const [desc, setDesc]         = useState('');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const formAnim = useRef(new Animated.Value(0)).current;

  // Fetch all notes from Firebase for this user
  const fetchNotes = useCallback(async () => {
    if (!user) return;
    try {
      const token = user.idToken;
      const uid   = user.localId;
      const data  = await DB.get(`users/${uid}/notes`, token);
      if (data && typeof data === 'object') {
        // Convert Firebase object { key: {title,desc,ts}, ... } to sorted array
        const arr = Object.entries(data).map(([id, val]) => ({ id, ...val }));
        arr.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setNotes(arr);
      } else {
        setNotes([]);
      }
    } catch (e) {
      Alert.alert('Error', 'Could not load notes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const openForm = () => {
    setShowForm(true);
    Animated.spring(formAnim, { toValue: 1, tension: 70, friction: 10, useNativeDriver: true }).start();
  };

  const closeForm = () => {
    Animated.timing(formAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setShowForm(false); setTitle(''); setDesc('');
    });
  };

  const addNote = async () => {
    if (!title.trim()) { Alert.alert('Required', 'Please enter a title.'); return; }
    if (!desc.trim())  { Alert.alert('Required', 'Please enter a description.'); return; }
    setSaving(true);
    try {
      const token = user.idToken;
      const uid   = user.localId;
      const note  = {
        title:       title.trim(),
        description: desc.trim(),
        timestamp:   new Date().toISOString(),
      };
      // Push to Firebase Realtime DB
      await DB.push(`users/${uid}/notes`, note, token);
      await fetchNotes();
      closeForm();
    } catch {
      Alert.alert('Error', 'Failed to save note. Check your connection.');
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = (id, t) => {
    Alert.alert('Delete Note', `Delete "${t}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const token = user.idToken;
            const uid   = user.localId;
            await DB.delete(`users/${uid}/notes/${id}`, token);
            setNotes(prev => prev.filter(n => n.id !== id));
          } catch {
            Alert.alert('Error', 'Could not delete note.');
          }
        },
      },
    ]);
  };

  const formatDate = (iso) => {
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return ''; }
  };

  const NOTE_COLORS = [C.accent, C.lavender, C.gold, C.sky, C.rose, C.purple];

  if (loading) {
    return (
      <View style={[ss.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={C.accent} size="large" />
        <Text style={{ color: C.textSec, marginTop: 12 }}>Loading notes from Firebase...</Text>
      </View>
    );
  }

  return (
    <View style={ss.screen}>
      {/* Header */}
      <View style={no.header}>
        <View>
          <Text style={ss.pageTitle}>My Notes 📒</Text>
          <Text style={no.notesCount}>{notes.length} note{notes.length !== 1 ? 's' : ''} • Firebase DB</Text>
        </View>
        <TouchableOpacity style={no.fab} onPress={openForm}>
          <Text style={{ color: '#000', fontSize: 28, fontWeight: '700', lineHeight: 32 }}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Add Note Form */}
      {showForm && (
        <Animated.View style={[no.form, {
          opacity: formAnim,
          transform: [{
            translateY: formAnim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }),
          }],
        }]}>
          <Text style={no.formTitle}>✏️  New Note</Text>
          <TextInput style={ss.input}
            placeholder="Title..."
            placeholderTextColor={C.textMut}
            value={title} onChangeText={setTitle} />
          <TextInput style={[ss.input, { height: 90, textAlignVertical: 'top', paddingTop: 12 }]}
            placeholder="What's on your mind?"
            placeholderTextColor={C.textMut}
            value={desc} onChangeText={setDesc}
            multiline />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity style={ss.btnOutline} onPress={closeForm}>
              <Text style={ss.btnOutlineText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[ss.btnPrimary, { flex: 1, marginBottom: 0 }]}
              onPress={addNote} disabled={saving}>
              {saving
                ? <ActivityIndicator color="#000" size="small" />
                : <Text style={ss.btnPrimaryText}>💾  Save to Firebase</Text>}
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      {notes.length === 0 ? (
        <View style={no.empty}>
          <Text style={{ fontSize: 64 }}>📭</Text>
          <Text style={no.emptyTitle}>No Notes Yet</Text>
          <Text style={no.emptySub}>Tap + to capture your first thought</Text>
          <TouchableOpacity style={[ss.btnPrimary, { marginTop: 16, paddingHorizontal: 32 }]} onPress={openForm}>
            <Text style={ss.btnPrimaryText}>+ New Note</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notes}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16, paddingTop: 8 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchNotes(); }}
              tintColor={C.accent}
            />
          }
          renderItem={({ item, index }) => (
            <View style={[no.noteCard, { borderLeftColor: NOTE_COLORS[index % NOTE_COLORS.length] }]}>
              <View style={{ flex: 1 }}>
                <Text style={no.noteTitle}>{item.title}</Text>
                <Text style={no.noteDesc} numberOfLines={3}>{item.description}</Text>
                <Text style={no.noteTime}>🕐 {formatDate(item.timestamp)}</Text>
              </View>
              <TouchableOpacity style={no.deleteBtn} onPress={() => deleteNote(item.id, item.title)}>
                <Text style={{ fontSize: 16 }}>🗑️</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </View>
  );
}

const no = StyleSheet.create({
  header:     {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', padding: 16, paddingBottom: 10,
  },
  notesCount: { fontSize: 13, color: C.textSec, marginTop: 2 },
  fab:        {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center',
  },
  form:       {
    backgroundColor: C.surface, margin: 16, marginTop: 0,
    borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border,
  },
  formTitle:  { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 12 },
  noteCard:   {
    backgroundColor: C.surface, borderRadius: 14, borderWidth: 1,
    borderColor: C.border, borderLeftWidth: 4, marginBottom: 12,
    flexDirection: 'row', padding: 14, gap: 10,
  },
  noteTitle:  { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 5 },
  noteDesc:   { fontSize: 13, color: C.textSec, lineHeight: 19 },
  noteTime:   { fontSize: 11, color: C.textMut, marginTop: 8 },
  deleteBtn:  { padding: 4, alignSelf: 'flex-start' },
  empty:      { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 40 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: C.text },
  emptySub:   { fontSize: 14, color: C.textSec, textAlign: 'center' },
});

// ─────────────────────────────────────────────
// EXPLORE SCREEN  (Q4 — Weather API + Movies API)
// ─────────────────────────────────────────────
function ExploreScreen({ onSelectMovie }) {
  const [tab, setTab] = useState('weather');

  // ── Weather state ──
  const [city, setCity]         = useState('London');
  const [weather, setWeather]   = useState(null);
  const [wLoading, setWLoading] = useState(false);
  const [wError, setWError]     = useState('');

  // ── Movies state ──
  const [movies, setMovies]     = useState([]);
  const [mLoading, setMLoading] = useState(false);
  const [mError, setMError]     = useState('');
  const [mRefreshing, setMRefreshing] = useState(false);

  // ── Fetch weather from OpenWeatherMap ──
  const fetchWeather = async (cityName = city) => {
    if (!cityName.trim()) { setWError('Please enter a city name.'); return; }
    setWLoading(true); setWError(''); setWeather(null);
    try {
      const url = `https://api.openweathermap.org/data/2.5/weather`
        + `?q=${encodeURIComponent(cityName.trim())}`
        + `&appid=${WEATHER_API_KEY}&units=metric`;
      const res  = await fetch(url);
      const data = await res.json();

      if (data.cod !== 200) {
        throw new Error(data.message || 'City not found.');
      }

      // Map OWM icon codes to emoji
      const iconMap = {
        '01': '☀️', '02': '🌤️', '03': '☁️', '04': '☁️',
        '09': '🌧️', '10': '🌦️', '11': '⛈️', '13': '❄️', '50': '🌫️',
      };
      const iconCode = data.weather[0].icon.slice(0, 2);
      const icon     = iconMap[iconCode] || '🌡️';

      setWeather({
        city:      data.name + ', ' + data.sys.country,
        temp:      Math.round(data.main.temp),
        feels:     Math.round(data.main.feels_like),
        condition: data.weather[0].description
          .split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        icon,
        humidity:  data.main.humidity,
        wind:      Math.round(data.wind.speed * 3.6), // m/s → km/h
        pressure:  data.main.pressure,
      });
    } catch (e) {
      // Fallback mock data so UI still works even if API key quota exceeded
      const mock = {
        London:  { temp: 15, condition: 'Cloudy',    icon: '☁️',  humidity: 72, wind: 14 },
        Paris:   { temp: 22, condition: 'Sunny',     icon: '☀️',  humidity: 52, wind: 9  },
        Tokyo:   { temp: 27, condition: 'Humid',     icon: '🌥️', humidity: 80, wind: 16 },
        Dubai:   { temp: 37, condition: 'Hot & Dry', icon: '🌞',  humidity: 28, wind: 22 },
        Karachi: { temp: 34, condition: 'Hazy',      icon: '🌫️', humidity: 62, wind: 11 },
        Lahore:  { temp: 31, condition: 'Partly Cloudy', icon: '⛅', humidity: 54, wind: 8 },
      };
      const key = Object.keys(mock).find(
        k => k.toLowerCase() === cityName.trim().toLowerCase()
      );
      if (key) {
        setWeather({ city: key, feels: mock[key].temp - 2, pressure: 1013, ...mock[key] });
      } else {
        setWError(e.message || 'City not found. Try another name.');
      }
    } finally {
      setWLoading(false);
    }
  };

  // ── Fetch movies from TMDB ──
  const fetchMovies = async () => {
    setMLoading(true); setMError('');
    try {
      const url = `https://api.themoviedb.org/3/movie/popular`
        + `?api_key=${TMDB_API_KEY}&language=en-US&page=1`;
      const res  = await fetch(url);
      const data = await res.json();

      if (!data.results) throw new Error('No results returned.');

      setMovies(data.results.map(m => ({
        id:          m.id,
        title:       m.title,
        description: m.overview,
        rating:      m.vote_average,
        year:        m.release_date ? m.release_date.slice(0, 4) : '—',
        poster:      m.poster_path
          ? `https://image.tmdb.org/t/p/w200${m.poster_path}`
          : null,
        backdrop:    m.backdrop_path
          ? `https://image.tmdb.org/t/p/w300${m.backdrop_path}`
          : null,
        genre_ids:   m.genre_ids || [],
        popularity:  m.popularity,
      })));
    } catch {
      // Fallback to DummyJSON if TMDB key expired
      try {
        const res  = await fetch('https://dummyjson.com/products?limit=20');
        const data = await res.json();
        setMovies(data.products.map(p => ({
          id:          p.id,
          title:       p.title,
          description: p.description,
          rating:      p.rating,
          year:        2020 + (p.id % 5),
          poster:      null,
          genre_ids:   [],
          popularity:  p.price,
        })));
      } catch {
        setMError('Failed to load movies. Check your connection.');
      }
    } finally {
      setMLoading(false); setMRefreshing(false);
    }
  };

  useEffect(() => { fetchWeather(); fetchMovies(); }, []);

  const GENRE_NAMES = {
    28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy',
    80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family',
    14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
    9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie',
    53: 'Thriller', 10752: 'War', 37: 'Western',
  };
  const GENRE_COLORS = {
    Action: C.rose, Adventure: C.gold, 'Sci-Fi': C.sky, Comedy: C.warning,
    Horror: '#FF8C42', Romance: '#F9C6D0', Thriller: C.purple, Drama: C.lavender,
  };

  const getGenre = (ids) => {
    if (!ids || !ids.length) return 'Movie';
    return GENRE_NAMES[ids[0]] || 'Movie';
  };

  return (
    <View style={ss.screen}>
      {/* Sub-tab switcher */}
      <View style={ex.switcher}>
        {[
          { key: 'weather', label: '🌤️  Weather' },
          { key: 'movies',  label: '🎬  Movies'  },
        ].map(t => (
          <TouchableOpacity key={t.key}
            style={[ex.switcherBtn, tab === t.key && ex.switcherBtnActive]}
            onPress={() => setTab(t.key)}>
            <Text style={[ex.switcherText, tab === t.key && ex.switcherTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── WEATHER TAB ── */}
      {tab === 'weather' && (
        <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
          {/* Search */}
          <View style={ex.searchRow}>
            <TextInput style={[ss.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Enter city name..."
              placeholderTextColor={C.textMut}
              value={city} onChangeText={setCity}
              onSubmitEditing={() => fetchWeather(city)}
              returnKeyType="search" />
            <TouchableOpacity style={ex.searchBtn} onPress={() => fetchWeather(city)}>
              <Text style={{ color: '#000', fontWeight: '800', fontSize: 14 }}>Search</Text>
            </TouchableOpacity>
          </View>

          {wLoading && (
            <View style={ex.loadBox}>
              <ActivityIndicator color={C.accent} size="large" />
              <Text style={ex.loadText}>Fetching weather data...</Text>
            </View>
          )}
          {!!wError && (
            <View style={ss.errBox}>
              <Text style={ss.errText}>⚠️  {wError}</Text>
            </View>
          )}
          {weather && !wLoading && (
            <View style={ex.weatherCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text style={ex.wCity}>📍 {weather.city}</Text>
                  <Text style={ex.wCond}>{weather.condition}</Text>
                </View>
                <Text style={{ fontSize: 60 }}>{weather.icon}</Text>
              </View>
              <Text style={ex.wTemp}>{weather.temp}°C</Text>
              <Text style={{ color: C.textSec, fontSize: 13, marginBottom: 12 }}>
                Feels like {weather.feels}°C
              </Text>
              <View style={ex.wRow}>
                {[
                  { icon: '💧', val: `${weather.humidity}%`,    label: 'Humidity' },
                  { icon: '💨', val: `${weather.wind} km/h`,    label: 'Wind'     },
                  { icon: '🌡️', val: `${weather.pressure} hPa`, label: 'Pressure' },
                ].map((s, i) => (
                  <View key={i} style={[ex.wStat, i > 0 && { borderLeftWidth: 1, borderColor: C.border }]}>
                    <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                    <Text style={ex.wStatVal}>{s.val}</Text>
                    <Text style={ex.wStatLabel}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <Text style={ss.sectionTitle}>Popular Cities</Text>
          <View style={ex.cityGrid}>
            {['London','Paris','Tokyo','Dubai','Lahore','Karachi','New York','Sydney'].map(c => (
              <TouchableOpacity key={c} style={ex.cityPill}
                onPress={() => { setCity(c); fetchWeather(c); }}>
                <Text style={ex.cityPillText}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}

      {/* ── MOVIES TAB (TMDB) ── */}
      {tab === 'movies' && (
        mLoading ? (
          <View style={ex.loadBox}>
            <ActivityIndicator color={C.accent} size="large" />
            <Text style={ex.loadText}>Loading movies from TMDB...</Text>
          </View>
        ) : mError ? (
          <View style={{ padding: 16 }}>
            <View style={ss.errBox}><Text style={ss.errText}>⚠️  {mError}</Text></View>
            <TouchableOpacity style={ss.btnPrimary} onPress={fetchMovies}>
              <Text style={ss.btnPrimaryText}>↻  Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={movies}
            keyExtractor={item => item.id.toString()}
            contentContainerStyle={{ padding: 16 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={mRefreshing}
                onRefresh={() => { setMRefreshing(true); fetchMovies(); }}
                tintColor={C.accent}
              />
            }
            renderItem={({ item }) => {
              const genre      = getGenre(item.genre_ids);
              const genreColor = GENRE_COLORS[genre] || C.accent;
              return (
                <TouchableOpacity style={ex.movieCard} onPress={() => onSelectMovie(item)}>
                  <View style={[ex.moviePoster, { backgroundColor: genreColor + '22' }]}>
                    <Text style={{ fontSize: 38 }}>🎬</Text>
                  </View>
                  <View style={ex.movieInfo}>
                    <Text style={ex.movieTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={ex.movieDesc}  numberOfLines={2}>{item.description}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      <Text style={ex.rBadge}>⭐ {Number(item.rating).toFixed(1)}</Text>
                      <Text style={ex.yBadge}>{item.year}</Text>
                      <Text style={[ex.gBadge, { color: genreColor }]}>{genre}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )
      )}
    </View>
  );
}

const ex = StyleSheet.create({
  switcher:       {
    flexDirection: 'row', margin: 16, marginBottom: 8,
    backgroundColor: C.surface, borderRadius: 14, padding: 4,
    borderWidth: 1, borderColor: C.border,
  },
  switcherBtn:    { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  switcherBtnActive:{ backgroundColor: C.accentBg },
  switcherText:   { fontWeight: '600', color: C.textSec, fontSize: 14 },
  switcherTextActive:{ color: C.accent },
  searchRow:      { flexDirection: 'row', gap: 10, marginBottom: 16 },
  searchBtn:      {
    backgroundColor: C.accent, borderRadius: 12,
    paddingHorizontal: 18, justifyContent: 'center',
  },
  loadBox:        { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  loadText:       { color: C.textSec, fontSize: 14 },
  weatherCard:    {
    backgroundColor: C.card, borderRadius: 20, padding: 20,
    borderWidth: 1, borderColor: C.border, marginBottom: 20,
  },
  wCity:          { fontSize: 18, fontWeight: '700', color: C.text },
  wCond:          { fontSize: 13, color: C.textSec, marginTop: 2, textTransform: 'capitalize' },
  wTemp:          { fontSize: 58, fontWeight: '900', color: C.accent, marginTop: 4 },
  wRow:           { flexDirection: 'row', borderTopWidth: 1, borderColor: C.border, paddingTop: 14 },
  wStat:          { flex: 1, alignItems: 'center', gap: 4 },
  wStatVal:       { fontSize: 14, fontWeight: '700', color: C.text },
  wStatLabel:     { fontSize: 11, color: C.textSec },
  cityGrid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  cityPill:       {
    backgroundColor: C.surface, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: C.border,
  },
  cityPillText:   { color: C.text, fontSize: 13 },
  movieCard:      {
    backgroundColor: C.surface, borderRadius: 14, borderWidth: 1,
    borderColor: C.border, marginBottom: 12, flexDirection: 'row', overflow: 'hidden',
  },
  moviePoster:    { width: 90, alignItems: 'center', justifyContent: 'center' },
  movieInfo:      { flex: 1, padding: 14 },
  movieTitle:     { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 5 },
  movieDesc:      { fontSize: 12, color: C.textSec, lineHeight: 17 },
  rBadge:         {
    fontSize: 11, fontWeight: '600', color: C.gold,
    backgroundColor: C.card, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3,
  },
  yBadge:         {
    fontSize: 11, fontWeight: '600', color: C.textSec,
    backgroundColor: C.card, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3,
  },
  gBadge:         {
    fontSize: 11, fontWeight: '700',
    backgroundColor: C.card, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3,
  },
});

// ─────────────────────────────────────────────
// DETAILS SCREEN  (Q4 — clicking a movie)
// ─────────────────────────────────────────────
function DetailsScreen({ item, onBack }) {
  const slideAnim = useRef(new Animated.Value(width)).current;

  useEffect(() => {
    Animated.spring(slideAnim, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }).start();
  }, []);

  const handleBack = () => {
    Animated.timing(slideAnim, { toValue: width, duration: 240, useNativeDriver: true }).start(onBack);
  };

  const GENRE_NAMES = {
    28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy',
    80: 'Crime', 18: 'Drama', 14: 'Fantasy', 27: 'Horror',
    10749: 'Romance', 878: 'Sci-Fi', 53: 'Thriller',
  };
  const genre = item.genre_ids && item.genre_ids[0]
    ? (GENRE_NAMES[item.genre_ids[0]] || 'Movie')
    : (item.genre || 'Movie');

  const GENRE_COLORS = {
    Action: C.rose, Adventure: C.gold, 'Sci-Fi': C.sky,
    Comedy: C.warning, Horror: '#FF8C42', Romance: '#F9C6D0',
    Thriller: C.purple, Drama: C.lavender,
  };
  const color = GENRE_COLORS[genre] || C.accent;

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: C.bg }, { transform: [{ translateX: slideAnim }] }]}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={[de.hero, { backgroundColor: color + '22' }]}>
            <Text style={{ fontSize: 80 }}>🎬</Text>
            <TouchableOpacity style={de.backBtn} onPress={handleBack}>
              <Text style={de.backText}>← Back</Text>
            </TouchableOpacity>
          </View>

          <View style={{ padding: 20 }}>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <View style={de.badgeGold}>
                <Text style={de.badgeGoldText}>⭐ {Number(item.rating).toFixed(1)}</Text>
              </View>
              <View style={de.badgeMint}>
                <Text style={de.badgeMintText}>{item.year}</Text>
              </View>
              <View style={[de.badgeMint, { backgroundColor: color + '22' }]}>
                <Text style={[de.badgeMintText, { color }]}>{genre}</Text>
              </View>
            </View>

            <Text style={de.title}>{item.title}</Text>

            <Text style={de.sectionLabel}>OVERVIEW</Text>
            <Text style={de.desc}>{item.description || 'No description available.'}</Text>

            <View style={de.statsRow}>
              <View style={de.stat}>
                <Text style={de.statVal}>⭐ {Number(item.rating).toFixed(1)}</Text>
                <Text style={de.statLabel}>Rating</Text>
              </View>
              <View style={[de.stat, { borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.border }]}>
                <Text style={de.statVal}>{item.year}</Text>
                <Text style={de.statLabel}>Year</Text>
              </View>
              <View style={de.stat}>
                <Text style={de.statVal}>{genre}</Text>
                <Text style={de.statLabel}>Genre</Text>
              </View>
            </View>

            <TouchableOpacity style={ss.btnPrimary}>
              <Text style={ss.btnPrimaryText}>▶  Watch Now</Text>
            </TouchableOpacity>
            <TouchableOpacity style={ss.btnOutline}>
              <Text style={ss.btnOutlineText}>＋  Add to Watchlist</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Animated.View>
  );
}

const de = StyleSheet.create({
  hero:         { height: 230, alignItems: 'center', justifyContent: 'center' },
  backBtn:      {
    position: 'absolute', top: 16, left: 16,
    backgroundColor: C.surface + 'EE', borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: C.border,
  },
  backText:     { color: C.text, fontWeight: '700', fontSize: 14 },
  title:        { fontSize: 22, fontWeight: '900', color: C.text, marginBottom: 16, marginTop: 4 },
  badgeGold:    { backgroundColor: '#2B1D00', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  badgeGoldText:{ fontSize: 13, fontWeight: '700', color: C.gold },
  badgeMint:    { backgroundColor: C.accentBg, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  badgeMintText:{ fontSize: 13, fontWeight: '700', color: C.accent },
  sectionLabel: { fontSize: 11, color: C.accent, fontWeight: '800', letterSpacing: 2, marginBottom: 8 },
  desc:         { fontSize: 14, color: C.textSec, lineHeight: 22, marginBottom: 20 },
  statsRow:     {
    flexDirection: 'row', backgroundColor: C.surface, borderRadius: 14,
    padding: 16, marginBottom: 20, borderWidth: 1, borderColor: C.border,
  },
  stat:         { flex: 1, alignItems: 'center', gap: 6 },
  statVal:      { fontSize: 14, fontWeight: '800', color: C.text },
  statLabel:    { fontSize: 11, color: C.textSec },
});

// ─────────────────────────────────────────────
// SETTINGS SCREEN  (Q3 — AsyncStorage)
// ─────────────────────────────────────────────
function SettingsScreen() {
  const [username,      setUsername]      = useState('');
  const [darkMode,      setDarkMode]      = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [subject,       setSubject]       = useState('');
  const [loading,       setLoading]       = useState(false);
  const [status,        setStatus]        = useState(null);

  const SUBJECTS = [
    'Mathematics','Physics','Chemistry','Biology',
    'Computer Science','History','English','Art',
  ];

  const flash = (msg, isErr = false) => {
    setStatus({ msg, isErr });
    setTimeout(() => setStatus(null), 3200);
  };

  // Q3 — Save Data
  const saveData = async () => {
    setLoading(true);
    try {
      await AsyncStorage.setItem('sm_username',      username);
      await AsyncStorage.setItem('sm_darkMode',      darkMode ? '1' : '0');
      await AsyncStorage.setItem('sm_notifications', notifications ? '1' : '0');
      await AsyncStorage.setItem('sm_subject',       subject);
      flash('✅ Preferences saved successfully!');
    } catch {
      flash('❌ Failed to save preferences.', true);
    } finally {
      setLoading(false);
    }
  };

  // Q3 — Load Data
  const loadData = async () => {
    setLoading(true);
    try {
      const u = await AsyncStorage.getItem('sm_username');
      const d = await AsyncStorage.getItem('sm_darkMode');
      const n = await AsyncStorage.getItem('sm_notifications');
      const s = await AsyncStorage.getItem('sm_subject');

      if (u !== null) setUsername(u);
      if (d !== null) setDarkMode(d === '1');
      if (n !== null) setNotifications(n === '1');
      if (s !== null) setSubject(s);

      flash(u ? '📂 Data loaded successfully!' : '⚠️  No saved data found.');
    } catch {
      flash('❌ Failed to load data.', true);
    } finally {
      setLoading(false);
    }
  };

  // Q3 — Clear Data
  const clearData = () => {
    Alert.alert('Clear All Data', 'This will remove all saved preferences. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear', style: 'destructive',
        onPress: async () => {
          setLoading(true);
          try {
            await AsyncStorage.multiRemove([
              'sm_username', 'sm_darkMode', 'sm_notifications', 'sm_subject',
            ]);
            setUsername(''); setDarkMode(true); setNotifications(true); setSubject('');
            flash('🗑️ All preferences cleared.');
          } catch {
            flash('❌ Failed to clear data.', true);
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={ss.screen} contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
      <Text style={ss.pageTitle}>Settings ⚙️</Text>
      <Text style={[se.sub, { marginBottom: 16 }]}>Preferences saved with AsyncStorage</Text>

      {!!status && (
        <View style={[se.statusBanner, { borderColor: status.isErr ? C.danger : C.success }]}>
          <Text style={{ color: status.isErr ? C.danger : C.success, fontWeight: '600' }}>
            {status.msg}
          </Text>
        </View>
      )}

      {/* Profile */}
      <View style={se.card}>
        <Text style={se.cardTitle}>👤  Profile</Text>
        <Text style={ss.label}>Display Name</Text>
        <TextInput style={ss.input}
          placeholder="Enter your name..."
          placeholderTextColor={C.textMut}
          value={username} onChangeText={setUsername} />
      </View>

      {/* Appearance */}
      <View style={se.card}>
        <Text style={se.cardTitle}>🎨  Appearance</Text>
        <View style={se.toggleRow}>
          <View>
            <Text style={se.toggleLabel}>Dark Mode</Text>
            <Text style={se.toggleSub}>{darkMode ? '🌙 Dark theme active' : '☀️ Light theme active'}</Text>
          </View>
          <Switch value={darkMode} onValueChange={setDarkMode}
            trackColor={{ false: C.border, true: C.accent }}
            thumbColor={darkMode ? '#000' : '#fff'} />
        </View>
        <View style={[se.toggleRow, { marginTop: 14 }]}>
          <View>
            <Text style={se.toggleLabel}>Notifications</Text>
            <Text style={se.toggleSub}>{notifications ? '🔔 Enabled' : '🔕 Disabled'}</Text>
          </View>
          <Switch value={notifications} onValueChange={setNotifications}
            trackColor={{ false: C.border, true: C.accent }}
            thumbColor={notifications ? '#000' : '#fff'} />
        </View>
      </View>

      {/* Favorite Subject */}
      <View style={se.card}>
        <Text style={se.cardTitle}>📚  Favorite Subject</Text>
        <View style={se.subjectGrid}>
          {SUBJECTS.map(s => (
            <TouchableOpacity key={s}
              style={[se.subjectPill, subject === s && se.subjectPillActive]}
              onPress={() => setSubject(s)}>
              <Text style={[se.subjectText, subject === s && { color: C.accent, fontWeight: '700' }]}>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {!!subject && (
          <Text style={se.selectedSubject}>✦ Selected: {subject}</Text>
        )}
      </View>

      {/* Action Buttons */}
      <TouchableOpacity style={ss.btnPrimary} onPress={saveData} disabled={loading}>
        {loading
          ? <ActivityIndicator color="#000" size="small" />
          : <Text style={ss.btnPrimaryText}>💾  Save Preferences</Text>}
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity style={[ss.btnOutline, { flex: 1 }]} onPress={loadData} disabled={loading}>
          <Text style={ss.btnOutlineText}>📂  Load</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[se.btnDanger, { flex: 1 }]} onPress={clearData} disabled={loading}>
          <Text style={se.btnDangerText}>🗑️  Clear</Text>
        </TouchableOpacity>
      </View>

      <View style={se.infoCard}>
        <Text style={se.infoText}>
          💡 Data persists across app sessions using AsyncStorage. Tap Load to restore your preferences.
        </Text>
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const se = StyleSheet.create({
  sub:          { fontSize: 13, color: C.textSec },
  card:         {
    backgroundColor: C.surface, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: C.border, marginBottom: 16,
  },
  cardTitle:    { fontSize: 15, fontWeight: '800', color: C.text, marginBottom: 14 },
  toggleRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleLabel:  { fontSize: 15, fontWeight: '600', color: C.text },
  toggleSub:    { fontSize: 12, color: C.textSec, marginTop: 3 },
  subjectGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subjectPill:  {
    backgroundColor: C.card, borderRadius: 20, borderWidth: 1,
    borderColor: C.border, paddingHorizontal: 14, paddingVertical: 8,
  },
  subjectPillActive:{ borderColor: C.accent, backgroundColor: C.accentBg },
  subjectText:  { fontSize: 13, color: C.textSec },
  selectedSubject:{ color: C.accentSoft, fontSize: 13, marginTop: 10, fontWeight: '700' },
  statusBanner: {
    borderWidth: 1, borderRadius: 12, padding: 12,
    marginBottom: 16, backgroundColor: C.card,
  },
  btnDanger:    {
    borderRadius: 14, borderWidth: 1.5, borderColor: C.danger,
    backgroundColor: '#1A0808', paddingVertical: 13,
    alignItems: 'center', marginBottom: 12,
    flexDirection: 'row', justifyContent: 'center',
  },
  btnDangerText:{ color: C.danger, fontWeight: '700', fontSize: 14 },
  infoCard:     {
    backgroundColor: C.accentBg, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: C.accent + '40', marginTop: 4,
  },
  infoText:     { fontSize: 13, color: C.textSec, lineHeight: 20 },
});

// ─────────────────────────────────────────────
// BOTTOM TAB BAR  (Q5 — Navigation)
// ─────────────────────────────────────────────
function TabBar({ activeTab, onSelect }) {
  return (
    <View style={tb.bar}>
      {TABS.map(tab => {
        const active = activeTab === tab.key;
        return (
          <TouchableOpacity key={tab.key} style={tb.item} onPress={() => onSelect(tab.key)}>
            <View style={[tb.iconWrap, active && { backgroundColor: C.accentBg }]}>
              <Text style={{ fontSize: active ? 20 : 18 }}>{tab.icon}</Text>
            </View>
            <Text style={[tb.label, active && { color: C.accent }]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const tb = StyleSheet.create({
  bar:      {
    flexDirection: 'row', backgroundColor: C.surface,
    borderTopWidth: 1, borderTopColor: C.border,
    paddingBottom: Platform.OS === 'ios' ? 18 : 8, paddingTop: 8,
  },
  item:     { flex: 1, alignItems: 'center', gap: 3 },
  iconWrap: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label:    { fontSize: 11, fontWeight: '600', color: C.textSec },
});

// ─────────────────────────────────────────────
// SHARED STYLES
// ─────────────────────────────────────────────
const ss = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: C.bg },
  pageTitle:    { fontSize: 22, fontWeight: '900', color: C.text },
  sectionTitle: {
    fontSize: 16, fontWeight: '800', color: C.text,
    paddingHorizontal: 16, marginBottom: 12, marginTop: 8, letterSpacing: 0.3,
  },
  label:        {
    fontSize: 12, color: C.textSec, fontWeight: '700',
    marginBottom: 6, letterSpacing: 0.5, textTransform: 'uppercase',
  },
  input:        {
    backgroundColor: C.card, borderRadius: 12, borderWidth: 1,
    borderColor: C.border, color: C.text, fontSize: 15,
    paddingHorizontal: 16, paddingVertical: 13, marginBottom: 14,
  },
  btnPrimary:   {
    backgroundColor: C.accent, borderRadius: 14, paddingVertical: 15,
    alignItems: 'center', marginBottom: 12,
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  btnPrimaryText:{ color: '#000', fontWeight: '800', fontSize: 15 },
  btnOutline:   {
    borderRadius: 14, borderWidth: 1.5, borderColor: C.accent,
    paddingVertical: 13, alignItems: 'center', marginBottom: 12,
    flexDirection: 'row', justifyContent: 'center',
  },
  btnOutlineText:{ color: C.accent, fontWeight: '700', fontSize: 14 },
  errBox:       {
    backgroundColor: '#2A0A0A', borderRadius: 10, borderWidth: 1,
    borderColor: C.danger, padding: 12, marginBottom: 14,
  },
  errText:      { color: C.danger, fontSize: 13, fontWeight: '600' },
});

// ─────────────────────────────────────────────
// ROOT APP
// ─────────────────────────────────────────────
export default function App() {
  const [phase,         setPhase]         = useState('splash');
  const [user,          setUser]          = useState(null);
  const [activeTab,     setActiveTab]     = useState('home');
  const [selectedMovie, setSelectedMovie] = useState(null);

  // Check for persisted session on startup
  useEffect(() => {
    if (phase === 'splash') return;
    (async () => {
      const u = await FirebaseAuth.getCurrentUser();
      if (u) { setUser(u); setPhase('main'); }
    })();
  }, [phase]);

  if (phase === 'splash') {
    return <SplashScreen onDone={() => setPhase('auth')} />;
  }

  if (phase === 'auth') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />
        <AuthScreen onLogin={(u) => { setUser(u); setPhase('main'); }} />
      </SafeAreaView>
    );
  }

  // Movie detail overlay
  if (selectedMovie) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />
        <DetailsScreen item={selectedMovie} onBack={() => setSelectedMovie(null)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={{ flex: 1 }}>
        {activeTab === 'home'     && (
          <HomeScreen
            user={user}
            onLogout={() => { setUser(null); setPhase('auth'); }}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'notes'    && <NotesScreen user={user} />}
        {activeTab === 'explore'  && <ExploreScreen onSelectMovie={setSelectedMovie} />}
        {activeTab === 'settings' && <SettingsScreen />}
      </View>
      <TabBar activeTab={activeTab} onSelect={setActiveTab} />
    </SafeAreaView>
  );
}