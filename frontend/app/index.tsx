import React, { useState, useEffect, createContext, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  RefreshControl,
  Switch,
  Dimensions,
  Image,
  ImageBackground,
  Animated,
  FlatList,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';

const { width, height } = Dimensions.get('window');

// API Configuration
const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://212.227.57.238:8001";

// 🎨 ULTRA-MODERN DESIGN SYSTEM - Das wird dir Angst machen!
const DS = {
  colors: {
    // 🚀 FUTURISTIC POLICE THEME
    primary: '#0052FF',        // Electric Blue
    primaryDark: '#0040CC',    // Darker Electric Blue
    secondary: '#FF1744',      // Danger Red
    accent: '#00FF88',         // Neon Green
    accentDark: '#00CC6A',     // Darker Neon Green
    success: '#00FF88',
    warning: '#FFD700',
    error: '#FF1744',
    
    // 🌙 ULTRA-DARK THEME
    bg: {
      primary: '#000000',           // Pure Black
      secondary: '#0A0A0F',         // Near Black
      card: '#1A1A2E',            // Dark Purple
      glass: 'rgba(26, 26, 46, 0.85)',
      glassLight: 'rgba(255, 255, 255, 0.05)',
      glassMedium: 'rgba(255, 255, 255, 0.1)',
      glassStrong: 'rgba(255, 255, 255, 0.15)',
    },
    
    text: {
      primary: '#FFFFFF',
      secondary: 'rgba(255, 255, 255, 0.8)',
      muted: 'rgba(255, 255, 255, 0.6)',
      accent: '#00FF88',
    },
    
    border: {
      primary: 'rgba(255, 255, 255, 0.1)',
      accent: 'rgba(0, 255, 136, 0.3)',
      glow: 'rgba(0, 255, 136, 0.5)',
    }
  },
  
  // 📏 SPACING SYSTEM
  space: {
    xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64
  },
  
  // 📱 TYPOGRAPHY
  text: {
    hero: { fontSize: 36, fontWeight: '900', letterSpacing: -1.5 },
    title: { fontSize: 28, fontWeight: '800', letterSpacing: -1 },
    heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
    subheading: { fontSize: 18, fontWeight: '600' },
    body: { fontSize: 16, fontWeight: '500' },
    caption: { fontSize: 14, fontWeight: '400' },
    small: { fontSize: 12, fontWeight: '500' },
  },
  
  // 🎯 RADIUS
  radius: { sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, full: 9999 },
  
  // ✨ SHADOWS & GLOWS
  shadow: {
    sm: {
      shadowColor: '#0052FF',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    md: {
      shadowColor: '#0052FF',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: '#0052FF',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 8,
    },
    glow: {
      shadowColor: '#00FF88',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 20,
      elevation: 15,
    },
    danger: {
      shadowColor: '#FF1744',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 16,
      elevation: 12,
    }
  }
};

// 🌟 ULTRA-MODERN COMPONENTS

// Glass Card Component
const GlassCard = ({ children, style, intensity = 'medium', glow = false, ...props }) => {
  const getBackground = () => {
    switch(intensity) {
      case 'light': return DS.colors.bg.glassLight;
      case 'strong': return DS.colors.bg.glassStrong;
      default: return DS.colors.bg.glassMedium;
    }
  };

  return (
    <View
      style={[
        {
          backgroundColor: getBackground(),
          borderRadius: DS.radius.lg,
          borderWidth: 1,
          borderColor: glow ? DS.colors.border.glow : DS.colors.border.accent,
          ...(glow ? DS.shadow.glow : DS.shadow.md),
        },
        style
      ]}
      {...props}
    >
      {children}
    </View>
  );
};

// Modern Button with Animations
const FutureButton = ({ 
  title, 
  onPress, 
  variant = 'primary', 
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  glow = false,
  style,
  ...props 
}) => {
  const [scaleAnim] = useState(new Animated.Value(1));
  const [glowAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    if (glow) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      ).start();
    }
  }, [glow]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  const getButtonStyle = () => {
    const base = {
      borderRadius: DS.radius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    };

    const sizes = {
      sm: { paddingHorizontal: 16, paddingVertical: 8, minHeight: 36 },
      md: { paddingHorizontal: 24, paddingVertical: 16, minHeight: 48 },
      lg: { paddingHorizontal: 32, paddingVertical: 20, minHeight: 56 },
    };

    return { ...base, ...sizes[size] };
  };

  const getColors = () => {
    if (disabled) {
      return {
        bg: DS.colors.bg.glassMedium,
        border: DS.colors.border.primary,
        text: DS.colors.text.muted,
        shadow: null,
      };
    }
    
    const variants = {
      primary: {
        bg: DS.colors.primary,
        border: DS.colors.primary,
        text: '#FFFFFF',
        shadow: DS.shadow.md,
      },
      secondary: {
        bg: DS.colors.bg.glassMedium,
        border: DS.colors.border.accent,
        text: DS.colors.accent,
        shadow: DS.shadow.sm,
      },
      danger: {
        bg: DS.colors.error,
        border: DS.colors.error,
        text: '#FFFFFF',
        shadow: glow ? DS.shadow.danger : DS.shadow.md,
      },
      success: {
        bg: DS.colors.success,
        border: DS.colors.success,
        text: '#000000',
        shadow: glow ? DS.shadow.glow : DS.shadow.md,
      },
    };

    return variants[variant] || variants.primary;
  };

  const colors = getColors();
  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 1],
  });

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        activeOpacity={0.8}
        {...props}
      >
        <Animated.View
          style={[
            getButtonStyle(),
            {
              backgroundColor: colors.bg,
              borderColor: colors.border,
              opacity: glow ? glowOpacity : 1,
              ...colors.shadow,
            }
          ]}
        >
          {icon && !loading && (
            <Ionicons name={icon} size={20} color={colors.text} style={{ marginRight: 8 }} />
          )}
          {loading ? (
            <ActivityIndicator color={colors.text} size="small" />
          ) : (
            <Text style={[DS.text.body, { color: colors.text, fontWeight: '600' }]}>{title}</Text>
          )}
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
  );
};

// Modern Input with Focus Animations
const FutureInput = ({ 
  placeholder, 
  value, 
  onChangeText, 
  icon,
  secureTextEntry = false,
  keyboardType = 'default',
  style,
  ...props 
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [borderAnim] = useState(new Animated.Value(0));
  const [glowAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(borderAnim, {
        toValue: isFocused ? 1 : 0,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }),
      Animated.timing(glowAnim, {
        toValue: isFocused ? 1 : 0,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: false,
      }),
    ]).start();
  }, [isFocused]);

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [DS.colors.border.primary, DS.colors.accent],
  });

  const shadowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.1, 0.4],
  });

  return (
    <Animated.View
      style={[
        {
          backgroundColor: DS.colors.bg.glassMedium,
          borderRadius: DS.radius.lg,
          borderWidth: 2,
          borderColor: borderColor,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 20,
          paddingVertical: 16,
          shadowColor: DS.colors.accent,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: shadowOpacity,
          shadowRadius: 8,
          elevation: isFocused ? 8 : 2,
        },
        style
      ]}
    >
      {icon && (
        <Ionicons 
          name={icon} 
          size={20} 
          color={isFocused ? DS.colors.accent : DS.colors.text.muted} 
          style={{ marginRight: 12 }} 
        />
      )}
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={DS.colors.text.muted}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        style={[
          DS.text.body,
          {
            flex: 1,
            color: DS.colors.text.primary,
          }
        ]}
        {...props}
      />
    </Animated.View>
  );
};

// Animated Stats Card
const StatsCard = ({ title, value, icon, color, trend, delay = 0 }) => {
  const [animation] = useState(new Animated.Value(0));
  const [countAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    setTimeout(() => {
      Animated.parallel([
        Animated.spring(animation, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(countAnim, {
          toValue: value,
          duration: 1500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
      ]).start();
    }, delay);
  }, [value]);

  return (
    <Animated.View
      style={{
        transform: [
          {
            scale: animation.interpolate({
              inputRange: [0, 1],
              outputRange: [0.8, 1],
            }),
          },
          {
            translateY: animation.interpolate({
              inputRange: [0, 1],
              outputRange: [30, 0],
            }),
          },
        ],
        opacity: animation,
      }}
    >
      <GlassCard 
        intensity="strong" 
        style={{ 
          padding: DS.space.lg, 
          margin: DS.space.sm, 
          flex: 1,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={[DS.text.caption, { color: DS.colors.text.muted, marginBottom: 4 }]}>
              {title}
            </Text>
            <Animated.Text style={[
              DS.text.hero, 
              { 
                color: color || DS.colors.accent,
                fontFamily: Platform.OS === 'ios' ? 'System' : 'Roboto',
              }
            ]}>
              {Math.round(countAnim._value) || value}
            </Animated.Text>
            {trend !== undefined && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                <Ionicons 
                  name={trend > 0 ? 'trending-up' : trend < 0 ? 'trending-down' : 'remove'} 
                  size={16} 
                  color={trend > 0 ? DS.colors.success : trend < 0 ? DS.colors.error : DS.colors.text.muted} 
                />
                <Text style={[
                  DS.text.small,
                  { 
                    color: trend > 0 ? DS.colors.success : trend < 0 ? DS.colors.error : DS.colors.text.muted,
                    marginLeft: 4,
                    fontWeight: '600',
                  }
                ]}>
                  {trend !== 0 ? `${Math.abs(trend)}%` : '0%'}
                </Text>
              </View>
            )}
          </View>
          <View style={{
            backgroundColor: `${color}15`,
            padding: 16,
            borderRadius: DS.radius.lg,
            borderWidth: 1,
            borderColor: `${color}30`,
          }}>
            <Ionicons name={icon} size={28} color={color} />
          </View>
        </View>
      </GlassCard>
    </Animated.View>
  );
};

// Theme Context
const ThemeContext = createContext();

const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
};

const ThemeProvider = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(true);

  const toggleTheme = async () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    try {
      await AsyncStorage.setItem('theme', newMode ? 'dark' : 'light');
    } catch (error) {
      console.error('Error saving theme:', error);
    }
  };

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme, colors: DS.colors }}>
      {children}
    </ThemeContext.Provider>
  );
};

// Auth Context
const AuthContext = React.createContext(null);

const useAuth = () => {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuthState();
    setupAxiosInterceptors();
  }, []);

  const setupAxiosInterceptors = () => {
    axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;
        
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          
          try {
            const savedToken = await AsyncStorage.getItem('stadtwache_token');
            const savedUser = await AsyncStorage.getItem('stadtwache_user');
            
            if (savedToken && savedUser) {
              const response = await axios.get(`${API_URL}/api/auth/me`, {
                headers: { Authorization: `Bearer ${savedToken}` }
              });
              
              axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
              originalRequest.headers['Authorization'] = `Bearer ${savedToken}`;
              
              return axios(originalRequest);
            }
          } catch (retryError) {
            await AsyncStorage.removeItem('stadtwache_token');
            await AsyncStorage.removeItem('stadtwache_user');
            setUser(null);
            setToken(null);
            delete axios.defaults.headers.common['Authorization'];
          }
        }
        
        return Promise.reject(error);
      }
    );
  };

  const checkAuthState = async () => {
    try {
      const savedToken = await AsyncStorage.getItem('stadtwache_token');
      const savedUser = await AsyncStorage.getItem('stadtwache_user');
      
      if (savedToken && savedUser) {
        try {
          const response = await axios.get(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${savedToken}` }
          });
          
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
          axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
          
        } catch (error) {
          await AsyncStorage.removeItem('stadtwache_token');
          await AsyncStorage.removeItem('stadtwache_user');
        }
      }
    } catch (error) {
      console.error('❌ Auto-Login Fehler:', error);
    } finally {
      await new Promise(resolve => setTimeout(resolve, 2000)); // Longer splash for effect
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const requestData = { email, password };
      const response = await axios.post(`${API_URL}/api/auth/login`, requestData);

      const { access_token, user: userData } = response.data;
      
      setToken(access_token);
      setUser(userData);
      
      await AsyncStorage.setItem('stadtwache_token', access_token);
      await AsyncStorage.setItem('stadtwache_user', JSON.stringify(userData));
      
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.detail || 'Verbindung zum Server fehlgeschlagen.' 
      };
    }
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    await AsyncStorage.removeItem('stadtwache_token');
    await AsyncStorage.removeItem('stadtwache_user');
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

// 🚀 ULTRA-MODERN LOGIN SCREEN
const UltraModernLoginScreen = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Animations
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(100));
  const [logoScale] = useState(new Animated.Value(0.5));
  const [particleAnims] = useState([...Array(20)].map(() => new Animated.Value(0)));

  useEffect(() => {
    // Entrance animations
    Animated.stagger(100, [
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 1000,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();

    // Floating particles animation
    particleAnims.forEach((anim, index) => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 3000 + Math.random() * 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 3000 + Math.random() * 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ).start();
    });
  }, []);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('⚠️ Fehler', 'Bitte E-Mail und Passwort eingeben');
      return;
    }

    setLoading(true);
    
    try {
      const result = await login(email.trim(), password.trim());
      setLoading(false);

      if (!result.success) {
        Alert.alert('❌ Anmeldung fehlgeschlagen', result.error);
      }
    } catch (error) {
      setLoading(false);
      Alert.alert('❌ Verbindungsfehler', 'Login fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung.');
    }
  };

  // Render floating particles
  const renderParticles = () => {
    return particleAnims.map((anim, index) => {
      const translateY = anim.interpolate({
        inputRange: [0, 1],
        outputRange: [height, -100],
      });
      
      const opacity = anim.interpolate({
        inputRange: [0, 0.1, 0.9, 1],
        outputRange: [0, 1, 1, 0],
      });

      return (
        <Animated.View
          key={index}
          style={{
            position: 'absolute',
            left: Math.random() * width,
            width: 4,
            height: 4,
            backgroundColor: DS.colors.accent,
            borderRadius: 2,
            opacity,
            transform: [{ translateY }],
          }}
        />
      );
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: DS.colors.bg.primary }}>
      {/* Animated Background */}
      <View style={StyleSheet.absoluteFillObject}>
        {/* Gradient Background Effect with Colors */}
        <View style={{
          position: 'absolute',
          top: -200,
          left: -100,
          width: 400,
          height: 400,
          backgroundColor: DS.colors.primary,
          opacity: 0.05,
          borderRadius: 200,
        }} />
        <View style={{
          position: 'absolute',
          bottom: -150,
          right: -100,
          width: 300,
          height: 300,
          backgroundColor: DS.colors.accent,
          opacity: 0.03,
          borderRadius: 150,
        }} />
        
        {/* Floating Particles */}
        {renderParticles()}
      </View>

      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        
        <KeyboardAvoidingView 
          style={{ flex: 1, padding: DS.space.xl }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Animated.View
            style={{
              flex: 1,
              justifyContent: 'center',
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* Header */}
            <View style={{ alignItems: 'center', marginBottom: DS.space.xxxl }}>
              <Animated.View
                style={{
                  transform: [{ scale: logoScale }],
                  marginBottom: DS.space.xl,
                }}
              >
                <GlassCard 
                  intensity="strong" 
                  glow
                  style={{ 
                    padding: DS.space.xl, 
                    borderRadius: DS.radius.full,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="shield-checkmark" size={72} color={DS.colors.accent} />
                </GlassCard>
              </Animated.View>
              
              <Text style={[
                DS.text.hero,
                { 
                  color: DS.colors.text.primary,
                  textAlign: 'center',
                  marginBottom: DS.space.sm,
                  textShadowColor: DS.colors.accent,
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 10,
                }
              ]}>
                STADTWACHE
              </Text>
              
              <Text style={[
                DS.text.subheading,
                { 
                  color: DS.colors.text.secondary,
                  textAlign: 'center',
                  letterSpacing: 2,
                }
              ]}>
                POLICE COMMAND CENTER
              </Text>

              <View style={{
                marginTop: DS.space.md,
                paddingVertical: DS.space.sm,
                paddingHorizontal: DS.space.lg,
                backgroundColor: DS.colors.bg.glassMedium,
                borderRadius: DS.radius.full,
                borderWidth: 1,
                borderColor: DS.colors.border.accent,
              }}>
                <Text style={[DS.text.small, { color: DS.colors.accent, fontWeight: '600' }]}>
                  SYSTEM OPERATIONAL
                </Text>
              </View>
            </View>

            {/* Form */}
            <View style={{ marginBottom: DS.space.xxl }}>
              <FutureInput
                placeholder="Benutzer-ID oder E-Mail"
                value={email}
                onChangeText={setEmail}
                icon="person"
                keyboardType="email-address"
                autoCapitalize="none"
                style={{ marginBottom: DS.space.lg }}
              />

              <FutureInput
                placeholder="Sicherheitscode"
                value={password}
                onChangeText={setPassword}
                icon="lock-closed"
                secureTextEntry
                style={{ marginBottom: DS.space.xl }}
              />

              <FutureButton
                title={loading ? "AUTHENTIFIZIERUNG..." : "SYSTEM ZUGANG"}
                onPress={handleLogin}
                icon={loading ? undefined : "arrow-forward"}
                loading={loading}
                disabled={!email.trim() || !password.trim() || loading}
                size="lg"
                glow={!loading}
                variant={loading ? "secondary" : "success"}
              />
            </View>

            {/* Footer */}
            <View style={{ alignItems: 'center' }}>
              <GlassCard 
                intensity="light" 
                style={{ 
                  paddingVertical: DS.space.md, 
                  paddingHorizontal: DS.space.lg,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <View style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: DS.colors.success,
                  marginRight: DS.space.sm,
                }}>
                  <Animated.View
                    style={{
                      ...StyleSheet.absoluteFillObject,
                      backgroundColor: DS.colors.success,
                      borderRadius: 4,
                      opacity: fadeAnim,
                    }}
                  />
                </View>
                <Text style={[
                  DS.text.caption,
                  { color: DS.colors.text.secondary, fontWeight: '600' }
                ]}>
                  SECURE CONNECTION ESTABLISHED
                </Text>
              </GlassCard>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

// 🚀 ULTRA-MODERN MAIN APP
const UltraModernMainApp = () => {
  const { user, logout, token } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [stats, setStats] = useState({ incidents: 0, officers: 0, messages: 0, alerts: 0 });
  const [recentIncidents, setRecentIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      // Load incidents
      try {
        const incidentsResponse = await axios.get(`${API_URL}/api/incidents`, config);
        setRecentIncidents(incidentsResponse.data || []);
        console.log('✅ Incidents loaded:', incidentsResponse.data?.length || 0);
      } catch (error) {
        console.error('❌ Error loading incidents:', error);
        setRecentIncidents([]);
      }
      
      // Load stats
      if (user?.role === 'admin') {
        try {
          const statsResponse = await axios.get(`${API_URL}/api/admin/stats`, config);
          setStats({
            incidents: statsResponse.data.total_incidents || 0,
            officers: statsResponse.data.total_users || 0,
            messages: statsResponse.data.total_messages || 0,
            alerts: 3, // Mock active alerts
          });
          console.log('✅ Admin stats loaded:', statsResponse.data);
        } catch (error) {
          console.error('❌ Error loading admin stats:', error);
          setStats({ incidents: 0, officers: 0, messages: 0, alerts: 0 });
        }
      } else {
        // For non-admin users, set stats based on incidents
        setStats(prev => ({
          ...prev,
          incidents: recentIncidents.length,
          officers: 12, // Mock data
          messages: 5,
          alerts: 1,
        }));
      }
    } catch (error) {
      console.error('❌ Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // Tab Navigation
  const tabs = [
    { id: 'dashboard', icon: 'speedometer', label: 'Command' },
    { id: 'incidents', icon: 'warning', label: 'Incidents' },
    { id: 'team', icon: 'people', label: 'Officers' },
    { id: 'reports', icon: 'document-text', label: 'Reports' },
    { id: 'profile', icon: 'person-circle', label: 'Profile' },
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardScreen stats={stats} incidents={recentIncidents} user={user} />;
      case 'incidents':
        return <IncidentsScreen incidents={recentIncidents} />;
      case 'team':
        return <TeamScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'profile':
        return <ProfileScreen user={user} onLogout={logout} />;
      default:
        return <DashboardScreen stats={stats} incidents={recentIncidents} user={user} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: DS.colors.bg.primary }}>
      {/* Background Effects */}
      <View style={StyleSheet.absoluteFillObject}>
        <View style={{
          position: 'absolute',
          top: -100,
          right: -50,
          width: 200,
          height: 200,
          backgroundColor: DS.colors.accent,
          opacity: 0.02,
          borderRadius: 100,
        }} />
      </View>

      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        
        {/* Header */}
        <GlassCard 
          intensity="strong" 
          style={{ 
            margin: DS.space.md,
            padding: DS.space.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={[DS.text.heading, { color: DS.colors.text.primary }]}>
              Officer {user?.username}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
              <View style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: DS.colors.success,
                marginRight: 6,
              }} />
              <Text style={[DS.text.caption, { color: DS.colors.text.secondary }]}>
                {user?.department || 'Active Duty'} • ID: {user?.badge_number || '001'}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity
              onPress={() => {/* Open notifications */}}
              style={{
                backgroundColor: DS.colors.bg.glassMedium,
                padding: 12,
                borderRadius: DS.radius.md,
                marginRight: DS.space.sm,
                borderWidth: 1,
                borderColor: DS.colors.border.primary,
              }}
            >
              <Ionicons name="notifications" size={20} color={DS.colors.accent} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {/* Open emergency */}}
              style={{
                backgroundColor: DS.colors.error + '20',
                padding: 12,
                borderRadius: DS.radius.md,
                borderWidth: 1,
                borderColor: DS.colors.error + '40',
              }}
            >
              <Ionicons name="warning" size={20} color={DS.colors.error} />
            </TouchableOpacity>
          </View>
        </GlassCard>

        {/* Content */}
        <ScrollView
          style={{ flex: 1 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          showsVerticalScrollIndicator={false}
        >
          {renderTabContent()}
        </ScrollView>

        {/* Bottom Navigation */}
        <GlassCard 
          intensity="strong" 
          style={{ 
            margin: DS.space.md,
            paddingVertical: DS.space.md,
            flexDirection: 'row',
            justifyContent: 'space-around',
          }}
        >
          {tabs.map((tab) => (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={{
                alignItems: 'center',
                padding: DS.space.sm,
                borderRadius: DS.radius.md,
                backgroundColor: activeTab === tab.id ? DS.colors.accent + '20' : 'transparent',
                minWidth: 60,
              }}
            >
              <Ionicons 
                name={tab.icon} 
                size={22} 
                color={activeTab === tab.id ? DS.colors.accent : DS.colors.text.muted} 
              />
              <Text style={[
                DS.text.small,
                { 
                  color: activeTab === tab.id ? DS.colors.accent : DS.colors.text.muted,
                  marginTop: 4,
                  fontWeight: activeTab === tab.id ? '600' : '400',
                }
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </GlassCard>
      </SafeAreaView>
    </View>
  );
};

// Dashboard Screen Component
const DashboardScreen = ({ stats, incidents, user }) => {
  return (
    <View style={{ padding: DS.space.md }}>
      {/* Stats Cards */}
      <View style={{ flexDirection: 'row', marginBottom: DS.space.lg }}>
        <StatsCard
          title="Active Incidents"
          value={stats.incidents}
          icon="warning"
          color={DS.colors.warning}
          trend={5}
          delay={0}
        />
        <StatsCard
          title="Officers On Duty"
          value={stats.officers}
          icon="people"
          color={DS.colors.accent}
          trend={-2}
          delay={200}
        />
      </View>

      <View style={{ flexDirection: 'row', marginBottom: DS.space.xl }}>
        <StatsCard
          title="Messages"
          value={stats.messages}
          icon="chatbubbles"
          color={DS.colors.primary}
          trend={12}
          delay={400}
        />
        <StatsCard
          title="Priority Alerts"
          value={stats.alerts}
          icon="flash"
          color={DS.colors.error}
          trend={0}
          delay={600}
        />
      </View>

      {/* Recent Incidents */}
      <GlassCard intensity="strong" style={{ padding: DS.space.lg, marginBottom: DS.space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: DS.space.md }}>
          <Ionicons name="time" size={20} color={DS.colors.accent} />
          <Text style={[
            DS.text.subheading,
            { color: DS.colors.text.primary, marginLeft: DS.space.sm }
          ]}>
            Live Incidents
          </Text>
        </View>
        
        {incidents.slice(0, 4).map((incident, index) => (
          <View 
            key={incident.id} 
            style={{ 
              marginBottom: index < 3 ? DS.space.md : 0,
              padding: DS.space.md,
              backgroundColor: DS.colors.bg.glassMedium,
              borderRadius: DS.radius.md,
              borderWidth: 1,
              borderColor: DS.colors.border.primary,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[DS.text.body, { color: DS.colors.text.primary, fontWeight: '600' }]}>
                  {incident.title}
                </Text>
                <Text style={[DS.text.caption, { color: DS.colors.text.muted, marginTop: 2 }]}>
                  📍 {incident.address}
                </Text>
                <Text style={[DS.text.small, { color: DS.colors.text.secondary, marginTop: 2 }]}>
                  🕐 {new Date(incident.created_at).toLocaleTimeString('de-DE')}
                </Text>
              </View>
              <View style={{
                backgroundColor: incident.priority === 'high' ? DS.colors.error + '20' : 
                                incident.priority === 'medium' ? DS.colors.warning + '20' : 
                                DS.colors.success + '20',
                paddingHorizontal: DS.space.sm,
                paddingVertical: DS.space.xs,
                borderRadius: DS.radius.sm,
                borderWidth: 1,
                borderColor: incident.priority === 'high' ? DS.colors.error + '40' : 
                             incident.priority === 'medium' ? DS.colors.warning + '40' : 
                             DS.colors.success + '40',
              }}>
                <Text style={[
                  DS.text.small,
                  { 
                    color: incident.priority === 'high' ? DS.colors.error : 
                           incident.priority === 'medium' ? DS.colors.warning : 
                           DS.colors.success,
                    fontWeight: '700',
                  }
                ]}>
                  {incident.priority?.toUpperCase()}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </GlassCard>

      {/* Quick Actions */}
      <View>
        <Text style={[
          DS.text.subheading,
          { color: DS.colors.text.primary, marginBottom: DS.space.md }
        ]}>
          Emergency Actions
        </Text>
        
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <View style={{ width: '48%', marginRight: '2%', marginBottom: DS.space.md }}>
            <FutureButton
              title="Report Incident"
              icon="add-circle"
              variant="secondary"
              size="md"
              onPress={() => {/* Handle incident creation */}}
            />
          </View>
          <View style={{ width: '48%', marginLeft: '2%', marginBottom: DS.space.md }}>
            <FutureButton
              title="SOS Emergency"
              icon="warning"
              variant="danger"
              size="md"
              glow
              onPress={() => {/* Handle SOS */}}
            />
          </View>
          <View style={{ width: '48%', marginRight: '2%', marginBottom: DS.space.md }}>
            <FutureButton
              title="Team Chat"
              icon="chatbubbles"
              variant="primary"
              size="md"
              onPress={() => {/* Handle chat */}}
            />
          </View>
          <View style={{ width: '48%', marginLeft: '2%', marginBottom: DS.space.md }}>
            <FutureButton
              title="Live Map"
              icon="location"
              variant="success"
              size="md"
              onPress={() => {/* Handle map */}}
            />
          </View>
        </View>
      </View>
    </View>
  );
};

// Placeholder screens
const IncidentsScreen = ({ incidents }) => (
  <View style={{ padding: DS.space.md }}>
    <GlassCard intensity="strong" style={{ padding: DS.space.lg }}>
      <Text style={[DS.text.heading, { color: DS.colors.text.primary, marginBottom: DS.space.md }]}>
        All Incidents ({incidents.length})
      </Text>
      <Text style={[DS.text.body, { color: DS.colors.text.secondary }]}>
        Complete incident management system will be implemented here.
      </Text>
    </GlassCard>
  </View>
);

const TeamScreen = () => (
  <View style={{ padding: DS.space.md }}>
    <GlassCard intensity="strong" style={{ padding: DS.space.lg }}>
      <Text style={[DS.text.heading, { color: DS.colors.text.primary, marginBottom: DS.space.md }]}>
        Officer Team Overview
      </Text>
      <Text style={[DS.text.body, { color: DS.colors.text.secondary }]}>
        Team management and communication features will be available here.
      </Text>
    </GlassCard>
  </View>
);

const ReportsScreen = () => (
  <View style={{ padding: DS.space.md }}>
    <GlassCard intensity="strong" style={{ padding: DS.space.lg }}>
      <Text style={[DS.text.heading, { color: DS.colors.text.primary, marginBottom: DS.space.md }]}>
        Report Center
      </Text>
      <Text style={[DS.text.body, { color: DS.colors.text.secondary }]}>
        Comprehensive reporting system for incident documentation.
      </Text>
    </GlassCard>
  </View>
);

const ProfileScreen = ({ user, onLogout }) => (
  <View style={{ padding: DS.space.md }}>
    <GlassCard intensity="strong" style={{ padding: DS.space.lg, alignItems: 'center' }}>
      <View style={{
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: DS.colors.accent + '20',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: DS.space.lg,
        borderWidth: 2,
        borderColor: DS.colors.accent + '40',
      }}>
        <Ionicons name="person" size={48} color={DS.colors.accent} />
      </View>
      
      <Text style={[DS.text.heading, { color: DS.colors.text.primary, marginBottom: DS.space.xs }]}>
        Officer {user?.username}
      </Text>
      <Text style={[DS.text.body, { color: DS.colors.text.secondary, marginBottom: DS.space.sm }]}>
        {user?.email}
      </Text>
      <Text style={[DS.text.caption, { color: DS.colors.text.muted, marginBottom: DS.space.xl }]}>
        Badge #{user?.badge_number || '001'} • {user?.department || 'Police Department'}
      </Text>
      
      <FutureButton
        title="Secure Logout"
        icon="log-out"
        variant="danger"
        size="lg"
        onPress={onLogout}
        style={{ width: '100%' }}
      />
    </GlassCard>
  </View>
);

// 🚀 LOADING SCREEN
const UltraModernLoadingScreen = () => {
  const [spinAnim] = useState(new Animated.Value(0));
  const [pulseAnim] = useState(new Animated.Value(1));
  const [progressAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    // Spinning animation
    Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Pulsing animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.3,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Progress animation
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 2000,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, []);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={{ flex: 1, backgroundColor: DS.colors.bg.primary }}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* Background Effects */}
      <View style={StyleSheet.absoluteFillObject}>
        <View style={{
          position: 'absolute',
          top: height * 0.2,
          left: -100,
          width: 300,
          height: 300,
          backgroundColor: DS.colors.primary,
          opacity: 0.03,
          borderRadius: 150,
        }} />
        <View style={{
          position: 'absolute',
          bottom: height * 0.2,
          right: -100,
          width: 250,
          height: 250,
          backgroundColor: DS.colors.accent,
          opacity: 0.02,
          borderRadius: 125,
        }} />
      </View>
      
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: DS.space.xl }}>
        <Animated.View
          style={{
            transform: [{ scale: pulseAnim }],
            marginBottom: DS.space.xxl,
          }}
        >
          <GlassCard 
            intensity="strong" 
            glow
            style={{ 
              padding: DS.space.xxl, 
              borderRadius: DS.radius.full,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Ionicons name="shield-checkmark" size={80} color={DS.colors.accent} />
            </Animated.View>
          </GlassCard>
        </Animated.View>
        
        <Text style={[
          DS.text.hero,
          { 
            color: DS.colors.text.primary,
            textAlign: 'center',
            marginBottom: DS.space.sm,
            textShadowColor: DS.colors.accent,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 15,
          }
        ]}>
          STADTWACHE
        </Text>
        
        <Text style={[
          DS.text.subheading,
          { 
            color: DS.colors.text.secondary,
            textAlign: 'center',
            marginBottom: DS.space.xl,
            letterSpacing: 1,
          }
        ]}>
          INITIALIZING SYSTEM...
        </Text>

        {/* Progress Bar */}
        <View style={{
          width: width * 0.6,
          height: 4,
          backgroundColor: DS.colors.bg.glassMedium,
          borderRadius: 2,
          overflow: 'hidden',
          marginBottom: DS.space.lg,
        }}>
          <Animated.View style={{
            height: '100%',
            width: progressWidth,
            backgroundColor: DS.colors.accent,
            borderRadius: 2,
          }} />
        </View>

        <Text style={[DS.text.caption, { color: DS.colors.text.muted }]}>
          Securing Connection • Loading Protocols • Standby
        </Text>
      </View>
    </View>
  );
};

// 🚀 MAIN APP COMPONENT
const App = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
};

const AppContent = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <UltraModernLoadingScreen />;
  }

  return user ? <UltraModernMainApp /> : <UltraModernLoginScreen />;
};

export default App;