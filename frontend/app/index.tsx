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
// Note: LinearGradient and BlurView are commented out for now as they need additional setup
// import { LinearGradient } from 'expo-linear-gradient';
// import { BlurView } from 'expo-blur';

const { width, height } = Dimensions.get('window');

// API Configuration
const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://212.227.57.238:8001";

// 🎨 ULTRA-MODERN DESIGN SYSTEM - Das wird dir Angst machen!
const DESIGN_SYSTEM = {
  colors: {
    // Futuristic Police Theme
    primary: '#0052FF', // Electric Blue
    primaryGradient: ['#0052FF', '#00BFFF', '#7C3AED'],
    secondary: '#FF1744', // Danger Red
    accent: '#00FF88', // Neon Green
    success: '#00FF88',
    warning: '#FFD700',
    error: '#FF1744',
    
    // Glass & Dark Theme
    dark: {
      background: '#000000',
      surface: 'rgba(15, 23, 42, 0.95)',
      glass: 'rgba(255, 255, 255, 0.1)',
      glassStrong: 'rgba(255, 255, 255, 0.15)',
      text: '#FFFFFF',
      textSecondary: 'rgba(255, 255, 255, 0.8)',
      textMuted: 'rgba(255, 255, 255, 0.6)',
      border: 'rgba(255, 255, 255, 0.2)',
      shadow: 'rgba(0, 82, 255, 0.3)',
    },
    
    light: {
      background: '#F8FAFC',
      surface: '#FFFFFF',
      glass: 'rgba(255, 255, 255, 0.9)',
      glassStrong: 'rgba(255, 255, 255, 0.95)',
      text: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
      border: 'rgba(0, 0, 0, 0.1)',
      shadow: 'rgba(0, 82, 255, 0.15)',
    }
  },
  
  // Modern Spacing System
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  
  // Typography Scale
  fonts: {
    title: {
      fontSize: 32,
      fontWeight: '900',
      letterSpacing: -1,
    },
    heading: {
      fontSize: 24,
      fontWeight: '700',
      letterSpacing: -0.5,
    },
    subheading: {
      fontSize: 18,
      fontWeight: '600',
    },
    body: {
      fontSize: 16,
      fontWeight: '500',
    },
    caption: {
      fontSize: 14,
      fontWeight: '400',
    },
    small: {
      fontSize: 12,
      fontWeight: '500',
    }
  },
  
  // Border Radius System
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  
  // Shadow System
  shadows: {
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
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: '#0052FF',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
      elevation: 8,
    },
    glow: {
      shadowColor: '#00FF88',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 20,
      elevation: 10,
    }
  }
};

// 🌟 ULTRA-MODERN COMPONENTS

// Glass Card Component
const GlassCard = ({ children, style, intensity = 'medium', gradient = false, ...props }) => {
  const getIntensity = () => {
    switch(intensity) {
      case 'light': return 'rgba(255, 255, 255, 0.05)';
      case 'medium': return 'rgba(255, 255, 255, 0.1)';
      case 'strong': return 'rgba(255, 255, 255, 0.15)';
      default: return 'rgba(255, 255, 255, 0.1)';
    }
  };

  if (gradient) {
    return (
      <LinearGradient
        colors={['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)']}
        style={[
          {
            borderRadius: DESIGN_SYSTEM.radius.lg,
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.2)',
            ...DESIGN_SYSTEM.shadows.md,
          },
          style
        ]}
        {...props}
      >
        {children}
      </LinearGradient>
    );
  }

  return (
    <View
      style={[
        {
          backgroundColor: getIntensity(),
          borderRadius: DESIGN_SYSTEM.radius.lg,
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.2)',
          ...DESIGN_SYSTEM.shadows.md,
        },
        style
      ]}
      {...props}
    >
      {children}
    </View>
  );
};

// Modern Button Component
const ModernButton = ({ 
  title, 
  onPress, 
  variant = 'primary', 
  size = 'medium',
  icon,
  loading = false,
  disabled = false,
  gradient = true,
  glow = false,
  style,
  ...props 
}) => {
  const [scaleAnim] = useState(new Animated.Value(1));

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
      borderRadius: DESIGN_SYSTEM.radius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      ...(glow ? DESIGN_SYSTEM.shadows.glow : DESIGN_SYSTEM.shadows.md),
    };

    switch(size) {
      case 'small':
        return { ...base, paddingHorizontal: 16, paddingVertical: 8, minHeight: 36 };
      case 'large':
        return { ...base, paddingHorizontal: 32, paddingVertical: 20, minHeight: 56 };
      default:
        return { ...base, paddingHorizontal: 24, paddingVertical: 16, minHeight: 48 };
    }
  };

  const getTextStyle = () => {
    switch(variant) {
      case 'secondary':
        return { color: DESIGN_SYSTEM.colors.primary, fontWeight: '600' };
      case 'danger':
        return { color: '#FFFFFF', fontWeight: '700' };
      default:
        return { color: '#FFFFFF', fontWeight: '700' };
    }
  };

  const getColors = () => {
    if (disabled) return ['rgba(255, 255, 255, 0.3)', 'rgba(255, 255, 255, 0.1)'];
    
    switch(variant) {
      case 'secondary':
        return ['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)'];
      case 'danger':
        return ['#FF1744', '#D32F2F'];
      case 'success':
        return ['#00FF88', '#00E676'];
      case 'warning':
        return ['#FFD700', '#FFC107'];
      default:
        return gradient ? DESIGN_SYSTEM.colors.primaryGradient : [DESIGN_SYSTEM.colors.primary, DESIGN_SYSTEM.colors.primary];
    }
  };

  const ButtonContent = () => (
    <>
      {icon && !loading && (
        <Ionicons name={icon} size={20} color={getTextStyle().color} style={{ marginRight: 8 }} />
      )}
      {loading ? (
        <ActivityIndicator color={getTextStyle().color} size="small" />
      ) : (
        <Text style={[DESIGN_SYSTEM.fonts.body, getTextStyle()]}>{title}</Text>
      )}
    </>
  );

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        activeOpacity={0.9}
        {...props}
      >
        <LinearGradient
          colors={getColors()}
          style={getButtonStyle()}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <ButtonContent />
        </LinearGradient>
      </TouchableOpacity>
    </Animated.View>
  );
};

// Modern Input Component
const ModernInput = ({ 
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

  useEffect(() => {
    Animated.timing(borderAnim, {
      toValue: isFocused ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [isFocused]);

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255, 255, 255, 0.2)', DESIGN_SYSTEM.colors.accent],
  });

  return (
    <Animated.View
      style={[
        {
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          borderRadius: DESIGN_SYSTEM.radius.lg,
          borderWidth: 2,
          borderColor: borderColor,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 20,
          paddingVertical: 16,
          ...DESIGN_SYSTEM.shadows.sm,
        },
        style
      ]}
    >
      {icon && (
        <Ionicons 
          name={icon} 
          size={20} 
          color={isFocused ? DESIGN_SYSTEM.colors.accent : 'rgba(255, 255, 255, 0.6)'} 
          style={{ marginRight: 12 }} 
        />
      )}
      <TextInput
        placeholder={placeholder}
        placeholderTextColor="rgba(255, 255, 255, 0.5)"
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        style={[
          DESIGN_SYSTEM.fonts.body,
          {
            flex: 1,
            color: '#FFFFFF',
          }
        ]}
        {...props}
      />
    </Animated.View>
  );
};

// Stats Card Component
const StatsCard = ({ title, value, icon, color, trend }) => {
  const [animation] = useState(new Animated.Value(0));

  useEffect(() => {
    Animated.spring(animation, {
      toValue: 1,
      tension: 50,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, []);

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
        ],
        opacity: animation,
      }}
    >
      <GlassCard intensity="strong" style={{ padding: 20, margin: 8, flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={[DESIGN_SYSTEM.fonts.caption, { color: 'rgba(255, 255, 255, 0.7)', marginBottom: 4 }]}>
              {title}
            </Text>
            <Text style={[DESIGN_SYSTEM.fonts.heading, { color: color || DESIGN_SYSTEM.colors.accent }]}>
              {value}
            </Text>
            {trend && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                <Ionicons 
                  name={trend > 0 ? 'trending-up' : 'trending-down'} 
                  size={16} 
                  color={trend > 0 ? DESIGN_SYSTEM.colors.success : DESIGN_SYSTEM.colors.error} 
                />
                <Text style={[
                  DESIGN_SYSTEM.fonts.small,
                  { 
                    color: trend > 0 ? DESIGN_SYSTEM.colors.success : DESIGN_SYSTEM.colors.error,
                    marginLeft: 4 
                  }
                ]}>
                  {Math.abs(trend)}%
                </Text>
              </View>
            )}
          </View>
          <View style={{
            backgroundColor: `${color}20`,
            padding: 12,
            borderRadius: DESIGN_SYSTEM.radius.md,
          }}>
            <Ionicons name={icon} size={24} color={color} />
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
  const [isDarkMode, setIsDarkMode] = useState(true); // Default to dark for modern look

  const toggleTheme = async () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    try {
      await AsyncStorage.setItem('theme', newMode ? 'dark' : 'light');
    } catch (error) {
      console.error('Error saving theme:', error);
    }
  };

  const colors = isDarkMode ? DESIGN_SYSTEM.colors.dark : DESIGN_SYSTEM.colors.light;

  const theme = {
    isDarkMode,
    toggleTheme,
    colors,
    ...DESIGN_SYSTEM
  };

  return (
    <ThemeContext.Provider value={theme}>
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
      await new Promise(resolve => setTimeout(resolve, 1500)); // Longer splash for better UX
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
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Animations
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(50));
  const [logoScale] = useState(new Animated.Value(0.8));

  useEffect(() => {
    // Entrance animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        easing: Easing.out(Easing.back(1.1)),
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Fehler', 'Bitte E-Mail und Passwort eingeben');
      return;
    }

    setLoading(true);
    
    try {
      const result = await login(email.trim(), password.trim());
      setLoading(false);

      if (!result.success) {
        Alert.alert('Anmeldung fehlgeschlagen', result.error);
      }
    } catch (error) {
      setLoading(false);
      Alert.alert('Verbindungsfehler', 'Login fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung.');
    }
  };

  return (
    <ImageBackground
      source={{ uri: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwMCIgaGVpZ2h0PSIxMDAwIiB2aWV3Qm94PSIwIDAgMTAwMCAxMDAwIiBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgo8ZGVmcz4KPGV4dCBpZD0iYmdHcmFkaWVudCIgeDI9IjEiIHkyPSIxIiBncmFkaWVudFVuaXRzPSJvYmplY3RCb3VuZGluZ0JveCI+CjxzdG9wIHN0b3AtY29sb3I9IiMwMDAwMDAiLz4KPHN0b3Agb2Zmc2V0PSIuNSIgc3RvcC1jb2xvcj0iIzAwMTIzNCIvPgo8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwMDA2MUEiLz4KPC9saW5lYXJHcmFkaWVudD4KPC9kZWZzPgo8cmVjdCB3aWR0aD0iMTAwMCIgaGVpZ2h0PSIxMDAwIiBmaWxsPSJ1cmwoI2JnR3JhZGllbnQpIi8+Cjwvc3ZnPgo=' }}
      style={{ flex: 1 }}
      resizeMode="cover"
    >
      <LinearGradient
        colors={['rgba(0, 82, 255, 0.1)', 'rgba(0, 0, 0, 0.8)', 'rgba(0, 0, 0, 0.9)']}
        style={{ flex: 1 }}
      >
        <SafeAreaView style={{ flex: 1 }}>
          <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
          
          <KeyboardAvoidingView 
            style={{ flex: 1, padding: 32 }}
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
              <View style={{ alignItems: 'center', marginBottom: 64 }}>
                <Animated.View
                  style={{
                    transform: [{ scale: logoScale }],
                    marginBottom: 32,
                  }}
                >
                  <GlassCard 
                    intensity="strong" 
                    style={{ 
                      padding: 24, 
                      borderRadius: DESIGN_SYSTEM.radius.full,
                      ...DESIGN_SYSTEM.shadows.glow,
                    }}
                  >
                    <Ionicons name="shield-checkmark" size={64} color={DESIGN_SYSTEM.colors.accent} />
                  </GlassCard>
                </Animated.View>
                
                <Text style={[
                  DESIGN_SYSTEM.fonts.title,
                  { 
                    color: '#FFFFFF',
                    textAlign: 'center',
                    marginBottom: 8,
                  }
                ]}>
                  STADTWACHE
                </Text>
                
                <Text style={[
                  DESIGN_SYSTEM.fonts.body,
                  { 
                    color: 'rgba(255, 255, 255, 0.8)',
                    textAlign: 'center',
                  }
                ]}>
                  Polizei Management System
                </Text>
              </View>

              {/* Form */}
              <View style={{ marginBottom: 48 }}>
                <ModernInput
                  placeholder="E-Mail Adresse"
                  value={email}
                  onChangeText={setEmail}
                  icon="mail"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={{ marginBottom: 20 }}
                />

                <ModernInput
                  placeholder="Passwort"
                  value={password}
                  onChangeText={setPassword}
                  icon="lock-closed"
                  secureTextEntry
                  style={{ marginBottom: 32 }}
                />

                <ModernButton
                  title={loading ? "Anmelden..." : "Anmelden"}
                  onPress={handleLogin}
                  icon={loading ? undefined : "log-in"}
                  loading={loading}
                  disabled={!email.trim() || !password.trim() || loading}
                  size="large"
                  glow
                />
              </View>

              {/* Footer */}
              <View style={{ alignItems: 'center' }}>
                <GlassCard intensity="light" style={{ paddingVertical: 12, paddingHorizontal: 20 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: DESIGN_SYSTEM.colors.success,
                      marginRight: 8,
                    }} />
                    <Text style={[
                      DESIGN_SYSTEM.fonts.caption,
                      { color: 'rgba(255, 255, 255, 0.9)' }
                    ]}>
                      Sichere Verbindung
                    </Text>
                  </View>
                </GlassCard>
              </View>
            </Animated.View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </LinearGradient>
    </ImageBackground>
  );
};

// 🚀 ULTRA-MODERN MAIN APP
const UltraModernMainApp = () => {
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [stats, setStats] = useState({ incidents: 0, officers: 0, messages: 0 });
  const [recentIncidents, setRecentIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      
      // Load incidents
      const incidentsResponse = await axios.get(`${API_URL}/api/incidents`, config);
      setRecentIncidents(incidentsResponse.data);
      
      // Load stats
      if (user?.role === 'admin') {
        const statsResponse = await axios.get(`${API_URL}/api/admin/stats`, config);
        setStats({
          incidents: statsResponse.data.total_incidents,
          officers: statsResponse.data.total_users,
          messages: statsResponse.data.total_messages
        });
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
    { id: 'dashboard', icon: 'speedometer', label: 'Dashboard' },
    { id: 'incidents', icon: 'warning', label: 'Vorfälle' },
    { id: 'team', icon: 'people', label: 'Team' },
    { id: 'reports', icon: 'document-text', label: 'Berichte' },
    { id: 'profile', icon: 'person', label: 'Profil' },
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardScreen stats={stats} incidents={recentIncidents} />;
      case 'incidents':
        return <IncidentsScreen incidents={recentIncidents} />;
      case 'team':
        return <TeamScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'profile':
        return <ProfileScreen user={user} onLogout={logout} />;
      default:
        return <DashboardScreen stats={stats} incidents={recentIncidents} />;
    }
  };

  return (
    <LinearGradient
      colors={['#000000', '#001234', '#00061A']}
      style={{ flex: 1 }}
    >
      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        
        {/* Header */}
        <GlassCard 
          intensity="strong" 
          style={{ 
            margin: 16,
            padding: 20,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View>
            <Text style={[DESIGN_SYSTEM.fonts.heading, { color: '#FFFFFF' }]}>
              Hallo, {user?.username}!
            </Text>
            <Text style={[DESIGN_SYSTEM.fonts.caption, { color: 'rgba(255, 255, 255, 0.7)' }]}>
              {user?.role} - {user?.department}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {/* Open notifications */}}
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
              padding: 12,
              borderRadius: DESIGN_SYSTEM.radius.md,
            }}
          >
            <Ionicons name="notifications" size={24} color={DESIGN_SYSTEM.colors.accent} />
          </TouchableOpacity>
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
            margin: 16,
            paddingVertical: 12,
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
                padding: 8,
                borderRadius: DESIGN_SYSTEM.radius.sm,
                backgroundColor: activeTab === tab.id ? 'rgba(0, 255, 136, 0.2)' : 'transparent',
              }}
            >
              <Ionicons 
                name={tab.icon} 
                size={24} 
                color={activeTab === tab.id ? DESIGN_SYSTEM.colors.accent : 'rgba(255, 255, 255, 0.6)'} 
              />
              <Text style={[
                DESIGN_SYSTEM.fonts.small,
                { 
                  color: activeTab === tab.id ? DESIGN_SYSTEM.colors.accent : 'rgba(255, 255, 255, 0.6)',
                  marginTop: 4,
                }
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </GlassCard>
      </SafeAreaView>
    </LinearGradient>
  );
};

// Dashboard Screen Component
const DashboardScreen = ({ stats, incidents }) => {
  return (
    <View style={{ padding: 16 }}>
      {/* Stats Cards */}
      <View style={{ flexDirection: 'row', marginBottom: 24 }}>
        <StatsCard
          title="Offene Vorfälle"
          value={stats.incidents}
          icon="warning"
          color={DESIGN_SYSTEM.colors.warning}
          trend={5}
        />
        <StatsCard
          title="Beamte im Dienst"
          value={stats.officers}
          icon="people"
          color={DESIGN_SYSTEM.colors.accent}
          trend={-2}
        />
      </View>

      <View style={{ flexDirection: 'row', marginBottom: 32 }}>
        <StatsCard
          title="Nachrichten"
          value={stats.messages}
          icon="chatbubbles"
          color={DESIGN_SYSTEM.colors.primary}
          trend={12}
        />
        <StatsCard
          title="Aktive Einsätze"
          value="3"
          icon="flash"
          color={DESIGN_SYSTEM.colors.error}
          trend={0}
        />
      </View>

      {/* Recent Incidents */}
      <GlassCard intensity="strong" style={{ padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <Ionicons name="time" size={20} color={DESIGN_SYSTEM.colors.accent} />
          <Text style={[
            DESIGN_SYSTEM.fonts.subheading,
            { color: '#FFFFFF', marginLeft: 8 }
          ]}>
            Aktuelle Vorfälle
          </Text>
        </View>
        
        {incidents.slice(0, 3).map((incident, index) => (
          <View key={incident.id} style={{ marginBottom: index < 2 ? 12 : 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[DESIGN_SYSTEM.fonts.body, { color: '#FFFFFF' }]}>
                  {incident.title}
                </Text>
                <Text style={[DESIGN_SYSTEM.fonts.caption, { color: 'rgba(255, 255, 255, 0.7)' }]}>
                  {incident.address}
                </Text>
              </View>
              <View style={{
                backgroundColor: incident.priority === 'high' ? DESIGN_SYSTEM.colors.error + '20' : 
                                incident.priority === 'medium' ? DESIGN_SYSTEM.colors.warning + '20' : 
                                DESIGN_SYSTEM.colors.success + '20',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: DESIGN_SYSTEM.radius.sm,
              }}>
                <Text style={[
                  DESIGN_SYSTEM.fonts.small,
                  { 
                    color: incident.priority === 'high' ? DESIGN_SYSTEM.colors.error : 
                           incident.priority === 'medium' ? DESIGN_SYSTEM.colors.warning : 
                           DESIGN_SYSTEM.colors.success 
                  }
                ]}>
                  {incident.priority.toUpperCase()}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </GlassCard>

      {/* Quick Actions */}
      <View style={{ marginTop: 24 }}>
        <Text style={[
          DESIGN_SYSTEM.fonts.subheading,
          { color: '#FFFFFF', marginBottom: 16 }
        ]}>
          Schnellaktionen
        </Text>
        
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <View style={{ width: '48%', marginRight: '2%', marginBottom: 12 }}>
            <ModernButton
              title="Vorfall melden"
              icon="add-circle"
              variant="secondary"
              onPress={() => {/* Handle incident creation */}}
            />
          </View>
          <View style={{ width: '48%', marginLeft: '2%', marginBottom: 12 }}>
            <ModernButton
              title="SOS Alarm"
              icon="warning"
              variant="danger"
              glow
              onPress={() => {/* Handle SOS */}}
            />
          </View>
        </View>
      </View>
    </View>
  );
};

// Placeholder screens (you can implement these based on your existing components)
const IncidentsScreen = ({ incidents }) => (
  <View style={{ padding: 16 }}>
    <Text style={[DESIGN_SYSTEM.fonts.heading, { color: '#FFFFFF', marginBottom: 16 }]}>
      Alle Vorfälle
    </Text>
    {/* Implement incidents list */}
  </View>
);

const TeamScreen = () => (
  <View style={{ padding: 16 }}>
    <Text style={[DESIGN_SYSTEM.fonts.heading, { color: '#FFFFFF', marginBottom: 16 }]}>
      Team Übersicht
    </Text>
    {/* Implement team overview */}
  </View>
);

const ReportsScreen = () => (
  <View style={{ padding: 16 }}>
    <Text style={[DESIGN_SYSTEM.fonts.heading, { color: '#FFFFFF', marginBottom: 16 }]}>
      Berichte
    </Text>
    {/* Implement reports list */}
  </View>
);

const ProfileScreen = ({ user, onLogout }) => (
  <View style={{ padding: 16 }}>
    <GlassCard intensity="strong" style={{ padding: 20, alignItems: 'center' }}>
      <View style={{
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: DESIGN_SYSTEM.colors.accent + '20',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
      }}>
        <Ionicons name="person" size={40} color={DESIGN_SYSTEM.colors.accent} />
      </View>
      
      <Text style={[DESIGN_SYSTEM.fonts.heading, { color: '#FFFFFF', marginBottom: 4 }]}>
        {user?.username}
      </Text>
      <Text style={[DESIGN_SYSTEM.fonts.body, { color: 'rgba(255, 255, 255, 0.7)', marginBottom: 24 }]}>
        {user?.email}
      </Text>
      
      <ModernButton
        title="Abmelden"
        icon="log-out"
        variant="danger"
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

  useEffect(() => {
    // Spinning animation
    Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 2000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Pulsing animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <LinearGradient
      colors={['#000000', '#001234', '#00061A']}
      style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      <Animated.View
        style={{
          transform: [{ scale: pulseAnim }],
          marginBottom: 32,
        }}
      >
        <GlassCard 
          intensity="strong" 
          style={{ 
            padding: 32, 
            borderRadius: DESIGN_SYSTEM.radius.full,
            ...DESIGN_SYSTEM.shadows.glow,
          }}
        >
          <Animated.View style={{ transform: [{ rotate: spin }] }}>
            <Ionicons name="shield-checkmark" size={64} color={DESIGN_SYSTEM.colors.accent} />
          </Animated.View>
        </GlassCard>
      </Animated.View>
      
      <Text style={[
        DESIGN_SYSTEM.fonts.title,
        { 
          color: '#FFFFFF',
          textAlign: 'center',
          marginBottom: 8,
        }
      ]}>
        STADTWACHE
      </Text>
      
      <Text style={[
        DESIGN_SYSTEM.fonts.body,
        { 
          color: 'rgba(255, 255, 255, 0.8)',
          textAlign: 'center',
        }
      ]}>
        Lädt das System...
      </Text>
    </LinearGradient>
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