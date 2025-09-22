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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
// Map functionality disabled for web compatibility
import AddUserModal from './components/AddUserModal';
import DiscordMessages from './components/DiscordMessages';
import GoogleMapsView from './components/GoogleMapsView';
import ShiftManagementComponent from './components/ShiftManagementComponent';

const { width, height } = Dimensions.get('window');

// API Configuration - Use environment variable
const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://212.227.57.238:8001";

// MOBILE RESPONSIVE - OPTIMIERT FÜR KLEINERE ANDROID GERÄTE
const isSmallScreen = width < 400;
const isMediumScreen = width >= 400 && width < 600;
const isVerySmallScreen = width < 360; // Für Redmi A5 und ähnlich kleine Geräte

// Theme Context für Dark/Light Mode
const ThemeContext = createContext();

const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
};

const ThemeProvider = ({ children, appConfig }) => {
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const savedTheme = await AsyncStorage.getItem('theme');
      if (savedTheme) {
        setIsDarkMode(savedTheme === 'dark');
      }
    } catch (error) {
      console.error('Error loading theme:', error);
    }
  };

  const toggleTheme = async () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    try {
      await AsyncStorage.setItem('theme', newMode ? 'dark' : 'light');
    } catch (error) {
      console.error('Error saving theme:', error);
    }
  };

  const getColors = (isDarkMode) => ({
    // 🎨 DYNAMISCHE FARBEN aus Admin-Konfiguration
    primary: appConfig?.primary_color || '#1E40AF',
    primaryLight: appConfig?.primary_color || '#3B82F6', 
    secondary: appConfig?.success_color || '#059669',
    accent: appConfig?.warning_color || '#F59E0B',
    success: appConfig?.success_color || '#10B981',
    warning: appConfig?.warning_color || '#F59E0B',
    error: appConfig?.error_color || '#EF4444',
    background: isDarkMode ? '#0F172A' : '#F8FAFC',
    surface: isDarkMode ? '#1E293B' : '#FFFFFF',
    card: isDarkMode ? '#334155' : '#FFFFFF',
    text: isDarkMode ? '#F8FAFC' : '#1E293B',
    textSecondary: isDarkMode ? '#CBD5E1' : '#475569',
    textMuted: isDarkMode ? '#94A3B8' : '#64748B',
    border: isDarkMode ? '#475569' : '#E2E8F0',
    overlay: 'rgba(0, 0, 0, 0.5)',
  });

  const theme = {
    isDarkMode,
    toggleTheme,
    colors: getColors(isDarkMode)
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
    // Response Interceptor für automatische Token-Erneuerung
    axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;
        
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          
          console.log('🔄 401 Fehler - Versuche Token-Erneuerung...');
          
          try {
            const savedToken = await AsyncStorage.getItem('stadtwache_token');
            const savedUser = await AsyncStorage.getItem('stadtwache_user');
            const API_BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "http://212.227.57.238:8001";
            
            if (savedToken && savedUser) {
              // Teste Token erneut
              const response = await axios.get(`${API_BASE}/api/auth/me`, {
                headers: { Authorization: `Bearer ${savedToken}` }
              });
              
              // Token ist wieder gültig
              console.log('✅ Token wieder gültig nach Server-Neustart');
              axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
              originalRequest.headers['Authorization'] = `Bearer ${savedToken}`;
              
              // Wiederhole Original-Request
              return axios(originalRequest);
            }
          } catch (retryError) {
            console.log('❌ Token-Erneuerung fehlgeschlagen, Logout...');
            // Nur bei echtem Token-Fehler ausloggen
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
      // KRITISCH: Warte bis API_URL gesetzt ist
      const API_BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "http://212.227.57.238:8001";
      console.log('🌐 Using API URL for auth check:', API_BASE);
      
      // Versuche gespeicherten Token zu laden
      const savedToken = await AsyncStorage.getItem('stadtwache_token');
      const savedUser = await AsyncStorage.getItem('stadtwache_user');
      
      if (savedToken && savedUser) {
        console.log('🔐 Gespeicherte Login-Daten gefunden');
        
        // Validiere Token mit Backend
        try {
          const response = await axios.get(`${API_BASE}/api/auth/me`, {
            headers: { Authorization: `Bearer ${savedToken}` }
          });
          
          console.log('✅ Token noch gültig, Auto-Login...');
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
          axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
          console.log('🔑 Default Authorization header gesetzt:', axios.defaults.headers.common['Authorization']);
          
        } catch (error) {
          console.log('❌ Token abgelaufen, lösche gespeicherte Daten');
          await AsyncStorage.removeItem('stadtwache_token');
          await AsyncStorage.removeItem('stadtwache_user');
        }
      }
    } catch (error) {
      console.error('❌ Auto-Login Fehler:', error);
    } finally {
      // Kurze Verzögerung für bessere UX
      await new Promise(resolve => setTimeout(resolve, 1000));
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      console.log('🔐 LOGIN ATTEMPT:', {
        email: email,
        password: password,
        emailType: typeof email,
        passwordType: typeof password,
        emailLength: email?.length,
        passwordLength: password?.length
      });
      
      const requestData = { email, password };
      console.log('📤 REQUEST DATA:', JSON.stringify(requestData));
      
      const response = await axios.post(`${API_URL}/api/auth/login`, requestData, {
        headers: {
          'Content-Type': 'application/json'
        }
      });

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
        error: error.response?.data?.detail || 'Verbindung zum Server fehlgeschlagen. Bitte versuchen Sie es später erneut.' 
      };
    }
  };

  const register = async (userData) => {
    try {
      const response = await axios.post(`${API_URL}/api/auth/register`, userData);
      return { success: true, user: response.data };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.detail || 'Registrierung fehlgeschlagen. Bitte versuchen Sie es später erneut.' 
      };
    }
  };

  const updateUser = async (updatedData) => {
    const updatedUser = { ...user, ...updatedData };
    setUser(updatedUser);
    await AsyncStorage.setItem('stadtwache_user', JSON.stringify(updatedUser));
  };

  const logout = async () => {
    try {
      console.log('🚪 Logout gestartet...');
      setUser(null);
      setToken(null);
      await AsyncStorage.removeItem('stadtwache_token');
      await AsyncStorage.removeItem('stadtwache_user');
      delete axios.defaults.headers.common['Authorization'];
      console.log('✅ Logout erfolgreich');
    } catch (error) {
      console.error('❌ Logout Fehler:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

// Modern Login Screen
const LoginScreen = ({ appConfig }) => {
  const { login } = useAuth();
  const { colors, isDarkMode } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);


  const handleLogin = async () => {
    console.log('🔍 FORM DEBUG:', { 
      email: email, 
      password: password,
      emailEmpty: !email,
      passwordEmpty: !password,
      emailTrimmed: email?.trim(),
      passwordTrimmed: password?.trim()
    });
    
    if (!email || !password) {
      Alert.alert('Fehler', 'Bitte E-Mail und Passwort eingeben');
      return;
    }

    // Trim whitespace and validate
    const cleanEmail = email.trim();
    const cleanPassword = password.trim();
    
    if (!cleanEmail || !cleanPassword) {
      Alert.alert('Fehler', 'E-Mail und Passwort dürfen nicht leer sein');
      return;
    }

    setLoading(true);
    console.log('🚀 LOGIN CALL:', { cleanEmail, cleanPassword });
    
    try {
      const result = await login(cleanEmail, cleanPassword);
      setLoading(false);

      if (!result.success) {
        console.log('❌ LOGIN FAILED:', result.error);
        Alert.alert('Verbindungsfehler', result.error);
      }
    } catch (error) {
      setLoading(false);
      console.log('💥 LOGIN CRASH PREVENTED:', error);
      Alert.alert('Verbindungsfehler', 'Login fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung.');
    }
  };

  // Schnell-Login entfernt auf Benutzerwunsch

  const dynamicStyles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.primary,
    },
    content: {
      flex: 1,
      padding: isVerySmallScreen ? 16 : isSmallScreen ? 20 : 32,
      justifyContent: 'center',
    },
    header: {
      alignItems: 'center',
      marginBottom: isVerySmallScreen ? 32 : isSmallScreen ? 48 : 64,
    },
    logoContainer: {
      marginBottom: isVerySmallScreen ? 16 : isSmallScreen ? 24 : 32,
    },
    logoCircle: {
      width: isVerySmallScreen ? 80 : isSmallScreen ? 100 : 120,
      height: isVerySmallScreen ? 80 : isSmallScreen ? 100 : 120,
      borderRadius: isVerySmallScreen ? 40 : isSmallScreen ? 50 : 60,
      backgroundColor: 'rgba(255, 255, 255, 0.15)',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 3,
      borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    title: {
      fontSize: isVerySmallScreen ? 28 : isSmallScreen ? 32 : 42,
      fontWeight: '800',
      color: '#FFFFFF',
      marginBottom: isSmallScreen ? 8 : 12,
      textAlign: 'center',
      letterSpacing: -1,
    },
    subtitle: {
      fontSize: isVerySmallScreen ? 14 : isSmallScreen ? 16 : 18,
      color: 'rgba(255, 255, 255, 0.9)',
      textAlign: 'center',
      fontWeight: '500',
    },
    form: {
      marginBottom: isVerySmallScreen ? 24 : isSmallScreen ? 36 : 48,
    },
    inputGroup: {
      marginBottom: isVerySmallScreen ? 16 : isSmallScreen ? 20 : 28,
    },
    inputLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: 'rgba(255, 255, 255, 0.95)',
      marginBottom: 12,
    },
    input: {
      backgroundColor: 'rgba(255, 255, 255, 0.12)',
      borderWidth: 2,
      borderColor: 'rgba(255, 255, 255, 0.25)',
      borderRadius: isVerySmallScreen ? 12 : 16,
      paddingHorizontal: isVerySmallScreen ? 16 : isSmallScreen ? 20 : 24,
      paddingVertical: isVerySmallScreen ? 12 : isSmallScreen ? 15 : 18,
      fontSize: isVerySmallScreen ? 14 : 16,
      color: '#FFFFFF',
      fontWeight: '500',
    },
    loginButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#FFFFFF',
      paddingVertical: isVerySmallScreen ? 14 : isSmallScreen ? 16 : 20,
      paddingHorizontal: isVerySmallScreen ? 20 : isSmallScreen ? 24 : 32,
      borderRadius: isVerySmallScreen ? 12 : 16,
      marginTop: isVerySmallScreen ? 16 : 24,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 12,
    },
    loginButtonDisabled: {
      backgroundColor: 'rgba(255, 255, 255, 0.7)',
    },
    loginButtonText: {
      color: colors.primary,
      fontSize: isVerySmallScreen ? 14 : isSmallScreen ? 16 : 18,
      fontWeight: '700',
      marginLeft: isVerySmallScreen ? 8 : 12,
    },
    registerLink: {
      alignItems: 'center',
      marginTop: 24,
      paddingVertical: 12,
    },
    registerLinkText: {
      color: colors.textSecondary,
      fontSize: 16,
      textDecorationLine: 'underline',
    },
    demoInfo: {
      marginTop: 24,
      padding: 20,
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    demoText: {
      color: 'rgba(255, 255, 255, 0.9)',
      fontSize: 16,
      fontWeight: '600',
      textAlign: 'center',
      marginBottom: 6,
    },
    demoSubtext: {
      color: 'rgba(255, 255, 255, 0.7)',
      fontSize: 14,
      textAlign: 'center',
    },
    footer: {
      alignItems: 'center',
    },
    footerText: {
      fontSize: 18,
      fontWeight: '600',
      color: 'rgba(255, 255, 255, 0.95)',
      marginBottom: 8,
    },
    statusText: {
      fontSize: 16,
      color: 'rgba(255, 255, 255, 0.8)',
      fontWeight: '500',
    },
  });

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      <KeyboardAvoidingView 
        style={dynamicStyles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={dynamicStyles.header}>
          <View style={dynamicStyles.logoContainer}>
            <View style={dynamicStyles.logoCircle}>
              <Ionicons name="shield-checkmark" size={56} color="#FFFFFF" />
            </View>
          </View>
          <Text style={dynamicStyles.title}>{appConfig.app_name}</Text>
          <Text style={dynamicStyles.subtitle}>{appConfig.organization_name}</Text>
        </View>

        <View style={dynamicStyles.form}>
          <View style={dynamicStyles.inputGroup}>
            <Text style={dynamicStyles.inputLabel}>E-Mail Adresse</Text>
            <TextInput
              style={dynamicStyles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="benutzer@stadtwache.de"
              placeholderTextColor="rgba(255, 255, 255, 0.6)"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          </View>

          <View style={dynamicStyles.inputGroup}>
            <Text style={dynamicStyles.inputLabel}>Passwort</Text>
            <TextInput
              style={dynamicStyles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Passwort eingeben"
              placeholderTextColor="rgba(255, 255, 255, 0.6)"
              secureTextEntry
            />
          </View>

          <TouchableOpacity 
            style={[dynamicStyles.loginButton, loading && dynamicStyles.loginButtonDisabled]}
            onPress={() => {
              console.log('🔐 Login-Button geklickt');
              handleLogin();
            }}
            disabled={!email.trim() || !password.trim() || loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Ionicons name="log-in" size={24} color={colors.primary} />
            )}
            <Text style={dynamicStyles.loginButtonText}>Anmelden</Text>
          </TouchableOpacity>


        </View>

        <View style={dynamicStyles.footer}>
          <Text style={dynamicStyles.footerText}>Stadtwache Schwelm</Text>
          <Text style={dynamicStyles.statusText}>🟢 Sichere Verbindung</Text>
        </View>


      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// Modern Map View for Incidents - Web-compatible version
const IncidentMapModal = ({ visible, onClose, incident }) => {
  const { colors } = useTheme();
  
  const dynamicStyles = StyleSheet.create({
    modalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.text,
    },
    closeButton: {
      padding: 8,
      backgroundColor: colors.card,
      borderRadius: 8,
    },
    mapContainer: {
      flex: 1,
      margin: 16,
      borderRadius: 16,
      overflow: 'hidden',
      elevation: 4,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
    },
    webMapContainer: {
      flex: 1,
      backgroundColor: colors.card,
      justifyContent: 'center',
      alignItems: 'center',
    },
    mapPlaceholder: {
      fontSize: 16,
      color: colors.textMuted,
      textAlign: 'center',
    },
    incidentInfo: {
      backgroundColor: colors.surface,
      margin: 16,
      padding: 20,
      borderRadius: 16,
      elevation: 4,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
    },
    incidentTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    incidentDetail: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    priorityBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      marginTop: 8,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#EF4444';
      case 'medium': return '#F59E0B';
      case 'low': return '#10B981';
      default: return colors.textMuted;
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={dynamicStyles.modalContainer}>
        <View style={dynamicStyles.header}>
          <TouchableOpacity style={dynamicStyles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={dynamicStyles.headerTitle}>Vorfall auf Karte</Text>
          <View style={{ width: 40 }} />
        </View>

        {incident ? (
          <GoogleMapsView incident={incident} />
        ) : (
          <View style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: colors.background
          }}>
            <Ionicons name="warning" size={64} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, marginTop: 16 }}>
              Keine Vorfall-Daten verfügbar
            </Text>
          </View>
        )}

        {incident && (
          <View style={dynamicStyles.incidentInfo}>
            <Text style={dynamicStyles.incidentTitle}>{incident.title}</Text>
            <Text style={dynamicStyles.incidentDetail}>📍 {incident.address}</Text>
            <Text style={dynamicStyles.incidentDetail}>
              🕒 {new Date(incident.created_at).toLocaleString('de-DE')}
            </Text>
            <Text style={dynamicStyles.incidentDetail}>📝 {incident.description}</Text>
            
            <View style={[
              dynamicStyles.priorityBadge,
              { backgroundColor: getPriorityColor(incident.priority) }
            ]}>
              <Text style={dynamicStyles.priorityText}>
                {incident.priority === 'high' ? '🚨 HOHE PRIORITÄT' : 
                 incident.priority === 'medium' ? '⚠️ MITTLERE PRIORITÄT' : 
                 '✅ NIEDRIGE PRIORITÄT'}
              </Text>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

// Modern Main App
const MainApp = ({ appConfig, setAppConfig }) => {
  console.log('🚀 MainApp rendering started...');
  
  const { user, updateUser, logout, token } = useAuth();
  const { colors, isDarkMode, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState('home');

  // Add error boundary logging
  useEffect(() => {
    console.log('✅ MainApp mounted successfully');
    console.log('👤 User state:', user ? user.username : 'No user');
    console.log('🔑 Token exists:', !!token);
  }, []);

  // Simplified initial render to test
  if (!user) {
    console.log('❌ MainApp: No user, should not happen after login');
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <Text style={{ color: colors.text }}>Benutzer wird geladen...</Text>
      </View>
    );
  }

  console.log('✅ MainApp: Rendering main interface for user:', user.username);
  const [stats, setStats] = useState({ incidents: 0, officers: 0, messages: 0 });
  
  // Team Chat State
  const [userTeam, setUserTeam] = useState(null);
  const [showTeamChatModal, setShowTeamChatModal] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');

  // District Assignment Modal
  const [showDistrictAssignmentModal, setShowDistrictAssignmentModal] = useState(false);
  const [showDistrictDetailModal, setShowDistrictDetailModal] = useState(false); // ✅ NEU: Detail-Modal State
  const [showTeamDetailModal, setShowTeamDetailModal] = useState(false); // ✅ NEU: Team-Detail-Modal State
  const [showTeamAssignmentModal, setShowTeamAssignmentModal] = useState(false); // ✅ NEU: Team-Assignment-Modal State
  // ✅ NEU: Multi-Select für Bezirks-Zuordnung (bis zu 3 Benutzer)
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null); // ✅ FIX: Für andere Funktionen die nur einen User brauchen
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null); // ✅ NEU: Team-Auswahl State
  const [selectedRole, setSelectedRole] = useState(null); // ✅ NEU: Rollen-Auswahl State
  const [availableDistricts, setAvailableDistricts] = useState([]);
  const [recentIncidents, setRecentIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showAdminSettingsModal, setShowAdminSettingsModal] = useState(false);
  
  // Neue Admin Modals
  // ✅ NEU: Sick Leave Management State
  const [showSickLeaveManagementModal, setShowSickLeaveManagementModal] = useState(false);
  
  // Handle sick leave approval/rejection
  const handleSickLeaveApproval = async (sickLeaveId, action) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/sick-leave/${sickLeaveId}/approve`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ action })
      });

      if (response.ok) {
        Alert.alert('✅ Erfolg', `Krankmeldung wurde ${action === 'approve' ? 'genehmigt' : 'abgelehnt'}!`);
        loadPendingSickLeave(); // Neu laden
      } else {
        Alert.alert('❌ Fehler', 'Aktion konnte nicht ausgeführt werden.');
      }
    } catch (error) {
      Alert.alert('❌ Netzwerkfehler', 'Verbindung zum Server fehlgeschlagen.');
    }
  };

  const [showVacationManagementModal, setShowVacationManagementModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [showTeamStatusModal, setShowTeamStatusModal] = useState(false);
  
  // Modal Transition Lock to prevent multiple modals
  const [modalTransitionLock, setModalTransitionLock] = useState(false);
  const [pendingTimeouts, setPendingTimeouts] = useState([]);
  
  // Neue Admin Daten
  const [pendingVacations, setPendingVacations] = useState([]);
  const [myVacations, setMyVacations] = useState([]); // ✅ FIX: Separate state for personal vacations
  const [pendingSickLeave, setPendingSickLeave] = useState([]); // ✅ FIX: Missing sick leave state
  const [attendanceList, setAttendanceList] = useState([]);
  const [teamStatusList, setTeamStatusList] = useState([]);
  
  // Benutzerübersicht
  const [showUserOverviewModal, setShowUserOverviewModal] = useState(false);
  const [userOverviewList, setUserOverviewList] = useState([]);
  
  // Rejection Modal für Urlaubsanträge
  const [showRejectionModal, setShowRejectionModal] = useState(false);
  const [rejectionVacationId, setRejectionVacationId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  
  // Admin Dashboard Modal
  const [showAdminDashboardModal, setShowAdminDashboardModal] = useState(false);
  
  // Team Creation (aus Admin-Dashboard)
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [newTeamData, setNewTeamData] = useState({
    name: '',
    description: '',
    district: '',
    max_members: 6,
    selectedMembers: []
  });
  const [availableUsers, setAvailableUsers] = useState([]);
  
  // ✅ NEU: Teams vom Backend laden mit Member-Count
  const [availableTeams, setAvailableTeams] = useState([]);
  
  // Benutzer-Auswahl für Team
  const [showUserSelectionModal, setShowUserSelectionModal] = useState(false);
  // selectedUsers bereits oben deklariert (Zeile 757) - keine doppelte Deklaration
  const [showSOSModal, setShowSOSModal] = useState(false);

  // SOS Alarm Function - Send real notification with GPS to all team members
  const sendSOSAlarm = async () => {
    try {
      console.log('🚨 SOS-Alarm wird gesendet...');
      
      // Vibration/Sound Alarm
      if (Platform.OS !== 'web') {
        try {
          const { Haptics } = require('expo-haptics');
          if (Haptics) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error), 500);
            setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error), 1000);
          }
        } catch (hapticsError) {
          console.log('⚠️ Haptics nicht verfügbar:', hapticsError.message);
        }
      }

      // Get GPS location with robust error handling
      let locationData = null;
      let locationStatus = 'Nicht verfügbar';
      
      try {
        console.log('📍 Starte GPS-Standort-Ermittlung...');
        
        // Import Location dynamically to avoid issues
        const Location = require('expo-location');
        
        // Request permissions
        console.log('📍 Fordere GPS-Berechtigung an...');
        const { status } = await Location.requestForegroundPermissionsAsync();
        
        if (status === 'granted') {
          console.log('✅ GPS-Berechtigung erhalten');
          
          // Get current position with timeout
          const location = await Promise.race([
            Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
              timeout: 10000,
            }),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('GPS Timeout')), 12000)
            )
          ]);
          
          locationData = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy,
            timestamp: location.timestamp
          };
          
          locationStatus = `${locationData.latitude.toFixed(6)}, ${locationData.longitude.toFixed(6)}`;
          console.log('✅ GPS-Standort ermittelt:', locationData);
          
        } else {
          console.log('❌ GPS-Berechtigung verweigert');
          locationStatus = 'Berechtigung verweigert';
        }
        
      } catch (locationError) {
        console.log('⚠️ GPS-Fehler:', locationError.message);
        locationStatus = `Fehler: ${locationError.message}`;
        
        // App soll NICHT crashen bei GPS-Problemen
        locationData = null;
      }

      // Send emergency broadcast to all team members (GPS or not)
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      const emergencyData = {
        type: 'sos_alarm',
        message: `🚨 NOTFALL-ALARM von ${user?.username}`,
        sender_id: user?.id,
        sender_name: user?.username,
        location: locationData,
        location_status: locationStatus,
        timestamp: new Date().toISOString(),
        priority: 'critical'
      };

      console.log('📡 Sende Notfall-Broadcast:', emergencyData);
      
      await axios.post(`${API_URL}/api/emergency/broadcast`, emergencyData, config);
      
      setShowSOSModal(false);
      
      const successMessage = locationData 
        ? `Alle Team-Mitglieder wurden alarmiert!\n📍 Standort: ${locationStatus}\n⚡ Genauigkeit: ±${Math.round(locationData.accuracy || 0)}m`
        : `Alle Team-Mitglieder wurden alarmiert!\n📍 Standort: ${locationStatus}`;
      
      Alert.alert(
        '🚨 SOS-ALARM GESENDET!', 
        successMessage,
        [{ text: 'OK', style: 'default' }]
      );
      
    } catch (error) {
      console.error('❌ SOS-Alarm Fehler:', error);
      
      // Auch bei Fehlern versuchen eine Basis-Nachricht zu senden
      try {
        const fallbackData = {
          type: 'sos_alarm',
          message: `🚨 NOTFALL-ALARM von ${user?.username} (Fallback)`,
          sender_id: user?.id,
          sender_name: user?.username,
          location: null,
          location_status: 'Unbekannt - Technischer Fehler',
          timestamp: new Date().toISOString(),
          priority: 'critical'
        };
        
        const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
        await axios.post(`${API_URL}/api/emergency/broadcast`, fallbackData, config);
        
        Alert.alert('🚨 SOS-ALARM GESENDET!', 'Notfall-Alarm wurde gesendet (ohne GPS-Standort)');
        setShowSOSModal(false);
        
      } catch (fallbackError) {
        console.error('❌ Auch Fallback-Alarm fehlgeschlagen:', fallbackError);
        Alert.alert('❌ Kritischer Fehler', 'SOS-Alarm konnte nicht gesendet werden. Bitte direkt Kollegen kontaktieren!');
      }
    }
  };
  
  // Profile states  
  const [userStatus, setUserStatus] = useState(user?.status || 'Im Dienst');
  const [profileData, setProfileData] = useState({
    username: user?.username || '',
    phone: user?.phone || '',
    service_number: user?.service_number || '',
    rank: user?.rank || '',
    department: user?.department || '',
    photo: user?.photo || '',
    // Neue Profil-Einstellungen
    notification_sound: user?.notification_sound || 'default',
    vibration_pattern: user?.vibration_pattern || 'standard',
    battery_saver_mode: user?.battery_saver_mode || false,
    check_in_interval: user?.check_in_interval || 30, // Minuten
    assigned_district: user?.assigned_district || '',
    patrol_team: user?.patrol_team || ''
  });

  // Incident states
  const [incidentFormData, setIncidentFormData] = useState({
    title: '',
    description: '',
    location: '',
    coordinates: null,
    priority: 'medium',
    incident_type: 'general',
    photo: '' // base64 encoded photo (optional)
  });
  const [submittingIncident, setSubmittingIncident] = useState(false);
  
  // Admin Settings States
  const [adminSettingsData, setAdminSettingsData] = useState({
    app_name: '',
    app_subtitle: '',
    app_icon: '',
    organization_name: '',
    primary_color: '',
    secondary_color: ''
  });

  // Report/Berichte states
  const [reports, setReports] = useState([]);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showReportDetailModal, setShowReportDetailModal] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [editingReport, setEditingReport] = useState(null);
  const [reportFormData, setReportFormData] = useState({
    title: '',
    content: '',
    shift_date: new Date().toISOString().split('T')[0],
    images: [] // Array for multiple images like incidents
  });
  const [savingReport, setSavingReport] = useState(false);

  // Team states
  const [usersByStatus, setUsersByStatus] = useState({});
  const [teamLoading, setTeamLoading] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  
  // Incidents states
  const [showIncidentsScreen, setShowIncidentsScreen] = useState(false);
  const [incidents, setIncidents] = useState([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [showIncidentDetailModal, setShowIncidentDetailModal] = useState(false);
  const [editingIncident, setEditingIncident] = useState(false);
  const [showIncidentMap, setShowIncidentMap] = useState(false);
  const [showAllIncidentsModal, setShowAllIncidentsModal] = useState(false);
  
  // Private Messaging States
  const [showPrivateMessageModal, setShowPrivateMessageModal] = useState(false);
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [privateMessage, setPrivateMessage] = useState('');
  const [privateMessages, setPrivateMessages] = useState([]);
  const [sendingPrivateMessage, setSendingPrivateMessage] = useState(false);
  
  // Chat Management States
  const [recentMessages, setRecentMessages] = useState([]);
  const [allMessages, setAllMessages] = useState([]);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showAllMessagesModal, setShowAllMessagesModal] = useState(false);
  const [selectedChat, setSelectedChat] = useState(null);
  const [chatReply, setChatReply] = useState('');
  
  // Private Chat Management States
  const [privateChats, setPrivateChats] = useState([]);
  const [showChatOptions, setShowChatOptions] = useState(null);
  const [editingChatName, setEditingChatName] = useState(null);
  const [newChatName, setNewChatName] = useState('');
  const [chatList, setChatList] = useState([]);
  const [selectedChatUser, setSelectedChatUser] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  
  // Channel States
  const [selectedChannel, setSelectedChannel] = useState('general');
  const [channelMessages, setChannelMessages] = useState({});
  
  // Location States
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationPermission, setLocationPermission] = useState(null);
  
  // Incident Form States
  const [sendingMessage, setSendingMessage] = useState(false);
  const [location, setLocation] = useState(''); // Missing location state
  
  // Notifications States
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  
  // Channel Chat States
  const [showChannelChatModal, setShowChannelChatModal] = useState(false);
  const [availableChannels, setAvailableChannels] = useState([
    { id: 'general', name: 'Allgemein', description: 'Allgemeine Kommunikation', color: '#3B82F6' },
    { id: 'emergency', name: 'Notfall', description: 'Nur für Notfälle', color: '#EF4444' },
    { id: 'service', name: 'Dienst', description: 'Dienstliche Mitteilungen', color: '#10B981' },
    { id: 'admin', name: 'Admin', description: 'Administratoren-Kanal', color: '#F59E0B' }
  ]);
  const [newChannelName, setNewChannelName] = useState('');
  const [showCreateChannelModal, setShowCreateChannelModal] = useState(false);
  const [selectedChannelIcon, setSelectedChannelIcon] = useState('💬');
  const [newChannelDescription, setNewChannelDescription] = useState('');
  const [channelVisibility, setChannelVisibility] = useState('public');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [availableMembers, setAvailableMembers] = useState([]);
  
  // Voice Message States
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioRecording, setAudioRecording] = useState(null);
  const [playingAudioId, setPlayingAudioId] = useState(null);
  const [audioPermission, setAudioPermission] = useState(false);
  
  // Modern Professional Chat System States
  const [showModernChatModal, setShowModernChatModal] = useState(false);
  const [currentChannelMessages, setCurrentChannelMessages] = useState([]);
  const [chatScrollViewRef, setChatScrollViewRef] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [chatUsers, setChatUsers] = useState({});
  const [chatInterval, setChatInterval] = useState(null);
  
  // Database states
  const [persons, setPersons] = useState([]);  
  const [showPersonModal, setShowPersonModal] = useState(false);
  const [showPersonDetailModal, setShowPersonDetailModal] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [editingPerson, setEditingPerson] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [personFilter, setPersonFilter] = useState('all');
  const [personFormData, setPersonFormData] = useState({
    first_name: '',
    last_name: '',
    address: '',
    age: '',
    birth_date: '',
    status: 'vermisst',
    description: '',
    last_seen_location: '',
    last_seen_date: '',
    contact_info: '',
    case_number: '',
    priority: 'medium',
    photo: '' // base64 encoded photo
  });
  const [personStats, setPersonStats] = useState({
    total_persons: 0,
    missing_persons: 0,
    wanted_persons: 0,
    found_persons: 0
  });
  const [savingPerson, setSavingPerson] = useState(false);
  const [databaseLoading, setDatabaseLoading] = useState(false);
  
  // Schichtverwaltung States
  const [shiftManagement, setShiftManagement] = useState({
    districts: [],
    teams: [],
    shifts: [],
    vacations: [],
    checkins: []
  });
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showVacationModal, setShowVacationModal] = useState(false);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState(null);
  const [checkInTimer, setCheckInTimer] = useState(null);
  const [missedCheckIns, setMissedCheckIns] = useState(0);
  
  // Schichtverwaltung Form Data
  const [shiftFormData, setShiftFormData] = useState({
    team_name: '',
    district: '',
    shift_start: '',
    shift_end: '',
    members: []
  });
  const [vacationFormData, setVacationFormData] = useState({
    user_id: '',
    start_date: '',
    end_date: '',
    reason: '',
    status: 'pending'
  });
  
  // ✅ NEU: Sick Leave (Krankmeldung) System
  const [showSickLeaveModal, setShowSickLeaveModal] = useState(false);
  const [sickLeaveFormData, setSickLeaveFormData] = useState({
    user_id: '',
    start_date: '',
    end_date: '',
    reason: '',
    medical_certificate: false
  });
  // myVacations bereits oben deklariert (Zeile 810) - keine doppelte Deklaration nötig
  // pendingVacations bereits oben deklariert (Zeile 783) - keine doppelte Deklaration
  
  useEffect(() => {
    if (selectedChannel && selectedChannel !== 'private') {
      loadChannelMessages(selectedChannel);
    }
  }, [selectedChannel]);

  useEffect(() => {
    loadData();
    loadRecentMessages();
    loadChatList();
    // Load initial channel messages
    loadChannelMessages('general');
    loadChannelMessages('emergency');  
    loadChannelMessages('service');
    if (user) {
      setUserStatus(user.status || 'Im Dienst');
      
      // ✅ FIX: profileData vollständig mit user-Daten synchronisieren
      const initialProfileData = {
        username: user.username || '',
        phone: user.phone || '',
        service_number: user.service_number || '',
        rank: user.rank || '',
        department: user.department || '',
        photo: user.photo || '',
        // ✅ WICHTIG: assigned_district aus user-Daten übernehmen
        notification_sound: user.notification_sound || 'default',
        vibration_pattern: user.vibration_pattern || 'standard',
        battery_saver_mode: user.battery_saver_mode || false,
        check_in_interval: user.check_in_interval || 30,
        assigned_district: user.assigned_district || '',
        patrol_team: user.patrol_team || ''
      };
      
      setProfileData(initialProfileData);
      console.log('✅ Initial profile data set, assigned_district:', initialProfileData.assigned_district);
      console.log('✅ User assigned_district:', user.assigned_district);
      
      // ✅ FIX EXTRA: Nach kurzer Verzögerung auch Backend-Profil laden
      setTimeout(async () => {
        try {
          const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
          const profileResponse = await axios.get(`${API_URL}/api/auth/profile`, config);
          
          const backendProfileData = {
            username: profileResponse.data.username || '',
            phone: profileResponse.data.phone || '',
            service_number: profileResponse.data.service_number || '',
            rank: profileResponse.data.rank || '',
            department: profileResponse.data.department || '',
            photo: profileResponse.data.photo || '',
            notification_sound: profileResponse.data.notification_sound || 'default',
            vibration_pattern: profileResponse.data.vibration_pattern || 'standard',
            battery_saver_mode: profileResponse.data.battery_saver_mode || false,
            check_in_interval: profileResponse.data.check_in_interval || 30,
            assigned_district: profileResponse.data.assigned_district || '',
            patrol_team: profileResponse.data.patrol_team || ''
          };
          
          setProfileData(backendProfileData);
          console.log('✅ Backend profile loaded, assigned_district:', backendProfileData.assigned_district);
        } catch (error) {
          console.error('⚠️ Backend profile load error:', error);
        }
      }, 1000);
      
      // Starte automatische Aktualisierung
      startAutoRefresh();
    }
    
    return () => {
      stopAutoRefresh();
    };
  }, [user]);

  // Auto-refresh Setup
  const [autoRefreshInterval, setAutoRefreshInterval] = useState(null);

  const startAutoRefresh = () => {
    // Verhindere mehrere Intervalle
    if (autoRefreshInterval) {
      clearInterval(autoRefreshInterval);
    }
    
    // Aktualisiere alle 30 Sekunden
    const interval = setInterval(() => {
      console.log('🔄 Auto-Aktualisierung der Daten...');
      
      // ✅ FIX: Heartbeat-Call hinzufügen für Online-Status-Updates
      sendHeartbeat();
      
      // Aktuelle Tab-Daten aktualisieren
      if (activeTab === 'home') {
        loadData();
        loadRecentMessages();
      } else if (activeTab === 'team') {
        loadUsersByStatus();
      } else if (activeTab === 'database') {
        loadPersons();
        loadPersonStats();
      } else if (activeTab === 'berichte') {
        loadReports();
      }
    }, 30000); // 30 Sekunden

    setAutoRefreshInterval(interval);
  };

  // ✅ FIX: Heartbeat-Funktion hinzufügen
  const sendHeartbeat = async () => {
    if (!token || !user) return;
    
    try {
      const config = {
        headers: { Authorization: `Bearer ${token}` }
      };
      
      await axios.post(`${API_URL}/api/users/heartbeat`, {}, config);
      console.log('💓 Heartbeat gesendet');
    } catch (error) {
      console.error('❌ Heartbeat-Fehler:', error);
    }
  };

  const stopAutoRefresh = () => {
    if (autoRefreshInterval) {
      clearInterval(autoRefreshInterval);
      setAutoRefreshInterval(null);
      console.log('⏹️ Auto-Aktualisierung gestoppt');
    }
  };

  // Load reports data
  const loadReports = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log('📄 Loading reports...');
      const reportsResponse = await axios.get(`${API_URL}/api/reports`, config);
      console.log('✅ Reports loaded:', reportsResponse.data.length);
      setReports(reportsResponse.data);
      
    } catch (error) {
      console.error('❌ Error loading reports:', error);
      setReports([]);
    }
  };

  // Save or update report
  const saveReport = async () => {
    if (!reportFormData.title || !reportFormData.content) {
      Alert.alert('⚠️ Fehler', 'Bitte füllen Sie Titel und Inhalt aus');
      return;
    }

    setSavingReport(true);

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const reportData = {
        title: reportFormData.title.trim(),
        content: reportFormData.content.trim(),
        shift_date: reportFormData.shift_date,
        author_id: user.id,
        author_name: user.username,
        images: reportFormData.images || []
      };

      if (editingReport) {
        // Update existing report
        console.log('📝 Updating report:', editingReport.id);
        const response = await axios.put(`${API_URL}/api/reports/${editingReport.id}`, reportData, config);
        console.log('✅ Report updated successfully');
        Alert.alert('✅ Erfolg', 'Bericht wurde erfolgreich aktualisiert!');
      } else {
        // Create new report
        console.log('📝 Creating new report');
        const response = await axios.post(`${API_URL}/api/reports`, reportData, config);
        console.log('✅ Report created successfully');
        Alert.alert('✅ Erfolg', 'Bericht wurde erfolgreich erstellt!');
      }

      setShowReportModal(false);
      setEditingReport(null);
      // Reset form data including images
      setReportFormData({
        title: '',
        content: '',
        shift_date: new Date().toISOString().split('T')[0],
        images: []
      });
      
      // Reload reports - verbesserte Fehlerbehandlung
      try {
        if (typeof loadReports === 'function') {
          await loadReports();
        }
      } catch (e) {
        console.log('loadReports Fehler:', e);
      }

    } catch (error) {
      console.error('❌ Error saving report:', error);
      Alert.alert('❌ Fehler', 'Bericht konnte nicht gespeichert werden');
    } finally {
      setSavingReport(false);
    }
  };

  // Create new report
  const createNewReport = () => {
    setEditingReport(null);
    setReportFormData({
      title: '',
      content: '',
      shift_date: new Date().toISOString().split('T')[0],
      images: []
    });
    setShowReportModal(true);
  };

  // Open report for editing
  const editReport = (report) => {
    setEditingReport(report);
    setReportFormData({
      title: report.title,
      content: report.content,
      shift_date: report.shift_date,
      images: report.images || []
    });
    setShowReportModal(true);
  };

  // View report details with status actions
  const viewReportDetails = (report) => {
    setSelectedReport(report);
    setShowReportDetailModal(true);
  };

  useEffect(() => {
    if (activeTab === 'team') {
      loadUsersByStatus();
      
      // Auto-refresh Team-Daten alle 30 Sekunden
      const teamRefreshInterval = setInterval(() => {
        console.log('🔄 Auto-refreshing team data...');
        loadUsersByStatus();
      }, 30000);
      
      return () => clearInterval(teamRefreshInterval);
    }
    if (activeTab === 'berichte') {
      loadReports();
    }
    if (activeTab === 'database') {
      loadPersons();
      loadPersonStats();
    }
  }, [activeTab]);

  useEffect(() => {
    if (showIncidentsScreen) {
      loadAllIncidents();
    }
  }, [showIncidentsScreen]);

  const loadData = async () => {
    setLoading(true);
    try {
      console.log('🔄 Loading incidents and stats...');
      console.log('🔗 API URL:', API_URL);
      console.log('👤 User:', user?.username, 'Token available:', !!token);
      
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      // Load incidents - CRITICAL FIX: Make sure this works without auth too
      try {
        const incidentsResponse = await axios.get(`${API_URL}/api/incidents`, config);
        console.log('✅ Incidents API response:', incidentsResponse.status, incidentsResponse.data.length, 'incidents');
        
        // CRITICAL FIX: Show all incidents, not just first 10
        const allIncidents = incidentsResponse.data || [];
        setRecentIncidents(allIncidents);
        
        console.log('📊 Setting incidents in state:', allIncidents.length);
        
        // Debug: Log first few incidents
        allIncidents.slice(0, 3).forEach((incident, i) => {
          console.log(`📋 Incident ${i+1}:`, {
            id: incident.id,
            title: incident.title,
            status: incident.status,
            created_at: incident.created_at
          });
        });
        
      } catch (incidentError) {
        console.error('❌ Error loading incidents:', incidentError);
        console.error('❌ Incident error details:', incidentError.response?.data);
        
        // Set empty array if error
        setRecentIncidents([]);
      }
      
      // Load stats if admin
      if (user?.role === 'admin') {
        try {
          const statsResponse = await axios.get(`${API_URL}/api/admin/stats`, config);
          setStats({
            incidents: statsResponse.data.total_incidents,
            officers: statsResponse.data.total_users,
            messages: statsResponse.data.total_messages
          });
          console.log('✅ Stats loaded:', statsResponse.data);
        } catch (statsError) {
          console.error('❌ Error loading stats:', statsError);
          // Set default stats on error
          setStats({ incidents: 0, officers: 0, messages: 0 });
        }
      } else {
        // For non-admin users, set stats based on actual data
        setStats(prev => ({
          ...prev,
          incidents: recentIncidents.length
        }));
      }

      // Load team data to count officers "Im Dienst" - FIXED
      console.log('👮‍♂️ Loading team data...');
      await loadUsersByStatus();
      
    } catch (error) {
      console.error('❌ Error in loadData:', error);
      Alert.alert('Verbindungsfehler', 'Kann Daten nicht vom Server laden. Bitte prüfen Sie Ihre Internetverbindung.');
    } finally {
      setLoading(false);
    }
  };

  const loadUsersByStatus = async () => {
    console.log('👮‍♂️ [DEBUG] Starting loadUsersByStatus...');
    setTeamLoading(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('👮‍♂️ [DEBUG] Making API call to /api/users/by-status...');
      const response = await axios.get(`${API_URL}/api/users/by-status`, config);
      console.log('👮‍♂️ [DEBUG] API Response status:', response.status);
      console.log('👮‍♂️ [DEBUG] API Response data:', response.data);
      
      setUsersByStatus(response.data);
      console.log('✅ [DEBUG] Team data loaded:', Object.keys(response.data).length, 'status groups');
      
      // Count officers "Im Dienst" for stats
      const imDienstOfficers = response.data['Im Dienst'] || [];
      const officersOnDuty = imDienstOfficers.length;
      
      console.log('👮‍♂️ [DEBUG] Officers "Im Dienst" array:', imDienstOfficers);
      console.log('👮‍♂️ [DEBUG] Officers count:', officersOnDuty);
      
      // CRITICAL: Update stats immediately
      setStats(prev => {
        const newStats = {
          ...prev,
          officers: officersOnDuty
        };
        console.log('📊 [DEBUG] Updating stats from', prev.officers, 'to', officersOnDuty);
        console.log('📊 [DEBUG] New stats object:', newStats);
        return newStats;
      });
      
      console.log('✅ [DEBUG] Stats should now show:', officersOnDuty, 'officers');
      
    } catch (error) {
      console.error('❌ [DEBUG] Error loading team data:', error);
      console.error('❌ [DEBUG] Error details:', error.response?.data);
      setUsersByStatus({});
      setStats(prev => ({ ...prev, officers: 0 }));
    } finally {
      setTeamLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    if (activeTab === 'team') {
      await loadUsersByStatus();
    }
    setRefreshing(false);
  };

  // Load available users for team assignment
  const loadAvailableUsers = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/users/by-status`, config);
      const allUsersData = Object.values(response.data).flat();
      setAvailableUsers(allUsersData || []);
    } catch (error) {
      console.error('❌ Error loading all users:', error);
      setAvailableUsers([]);
    }
  };

  // Load teams from backend with member counts
  const loadTeams = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/teams`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const teams = await response.json();
        console.log('👥 Teams loaded from backend:', teams);
        setAvailableTeams(teams || []);
      } else {
        console.error('❌ Fehler beim Laden der Teams');
        // Fallback zu statischen Teams
        setAvailableTeams([
          { id: 'alpha', name: 'Team Alpha', description: 'Streifenpolizei - Haupteinsatz', status: '0 Mitglieder' },
          { id: 'bravo', name: 'Team Bravo', description: 'Verkehrspolizei', status: '0 Mitglieder' },
          { id: 'charlie', name: 'Team Charlie', description: 'Ermittlungen', status: '0 Mitglieder' }
        ]);
      }
    } catch (error) {
      console.error('❌ Network error loading teams:', error);
      setAvailableTeams([]);
    }
  };

  // Load available districts for district assignment
  const loadAvailableDistricts = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/admin/districts`, config);
      setAvailableDistricts(response.data || []);
    } catch (error) {
      console.error('❌ Error loading districts:', error);
      // Fallback to default districts if API fails
      setAvailableDistricts([
        { id: '1', name: 'Zentrum', area: 'Innenstadt' },
        { id: '2', name: 'Nord', area: 'Nördlicher Bereich' },
        { id: '3', name: 'Süd', area: 'Südlicher Bereich' },
        { id: '4', name: 'Ost', area: 'Östlicher Bereich' },
        { id: '5', name: 'West', area: 'Westlicher Bereich' }
      ]);
    }
  };

  const saveProfile = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      const updates = { 
        username: profileData.username,
        phone: profileData.phone,
        service_number: profileData.service_number,
        rank: profileData.rank,
        department: profileData.department,
        status: userStatus,
        photo: profileData.photo, // Include photo in updates!
        // ✅ FIX: Admin-Only Felder entfernt - assigned_district und patrol_team
        // Neue Profil-Einstellungen hinzufügen
        notification_sound: profileData.notification_sound,
        vibration_pattern: profileData.vibration_pattern,
        battery_saver_mode: profileData.battery_saver_mode,
        check_in_interval: profileData.check_in_interval
        // ❌ ENTFERNT: assigned_district und patrol_team - nur Admins dürfen diese ändern
      };
      
      // Wenn Admin einen anderen Benutzer bearbeitet
      if (editingUser && user?.role === 'admin') {
        const userResponse = await axios.put(`${API_URL}/api/users/${editingUser.id}`, updates, config);
        Alert.alert('✅ Erfolg', `Benutzer ${editingUser.username} wurde erfolgreich aktualisiert!`);
        setEditingUser(null);
        await loadUsersByStatus(); // Team-Liste neu laden
      } else {
        // Normales Profil-Update
        const response = await axios.put(`${API_URL}/api/auth/profile`, updates, config);
        
        // ✅ FIX: User-Kontext UND profileData gleichzeitig aktualisieren
        await updateUser(response.data);
        setUserStatus(response.data.status);
        
        // ✅ FIX: profileData sofort mit aktuellen Backend-Daten synchronisieren
        const updatedProfileData = {
          username: response.data.username,
          phone: response.data.phone || '',
          service_number: response.data.service_number || '',
          rank: response.data.rank || '',
          department: response.data.department || '',
          photo: response.data.photo || '',
          // Neue Profil-Einstellungen aktualisieren
          notification_sound: response.data.notification_sound || 'default',
          vibration_pattern: response.data.vibration_pattern || 'standard',
          battery_saver_mode: response.data.battery_saver_mode || false,
          check_in_interval: response.data.check_in_interval || 30,
          assigned_district: response.data.assigned_district || '',
          patrol_team: response.data.patrol_team || ''
        };
        
        setProfileData(updatedProfileData);
        console.log('✅ Profile updated, new assigned_district:', updatedProfileData.assigned_district);
        
        Alert.alert('✅ Erfolg', 'Profil wurde erfolgreich aktualisiert!');
      }
      
      setShowProfileModal(false);
      
    } catch (error) {
      console.error('❌ Profile update error:', error);
      Alert.alert('❌ Fehler', 'Profil konnte nicht gespeichert werden');
    }
  };

  const deleteUser = async (userId, username) => {
    if (!userId) {
      Alert.alert('❌ Fehler', 'Benutzer-ID ist ungültig');
      return;
    }

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('🗑️ Lösche Benutzer:', userId, username);
      console.log('🔑 Using token:', token ? 'Yes' : 'No');
      console.log('🌐 API URL:', `${API_URL}/api/users/${userId}`);
      
      const response = await axios.delete(`${API_URL}/api/users/${userId}`, config);
      console.log('✅ Benutzer gelöscht:', response.status);
      
      Alert.alert('✅ Erfolg', `Benutzer ${username} wurde erfolgreich gelöscht!`);
      await loadUsersByStatus(); // Team-Liste neu laden
      
    } catch (error) {
      console.error('❌ User delete error:', error);
      console.error('❌ Error details:', error.response?.data);
      console.error('❌ Error status:', error.response?.status);
      
      let errorMsg = 'Benutzer konnte nicht gelöscht werden';
      
      if (error.response?.status === 403) {
        errorMsg = 'Keine Berechtigung. Nur Administratoren können Benutzer löschen.';
      } else if (error.response?.status === 404) {
        errorMsg = 'Benutzer nicht gefunden.';
      } else if (error.response?.status === 400) {
        errorMsg = error.response?.data?.detail || 'Fehlerhafte Anfrage.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMsg = error.response.data.message;
      }
      
      Alert.alert('❌ Löschen fehlgeschlagen', errorMsg);
    }
  };

  // Personen-Datenbank Funktionen
  const loadPersons = async () => {
    setDatabaseLoading(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('📇 Loading persons database...');
      const response = await axios.get(`${API_URL}/api/persons`, config);
      console.log('✅ Persons loaded:', response.data.length);
      setPersons(response.data);
      
    } catch (error) {
      console.error('❌ Error loading persons:', error);
      setPersons([]);
    } finally {
      setDatabaseLoading(false);
    }
  };

  const loadPersonStats = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      const response = await axios.get(`${API_URL}/api/persons/stats/overview`, config);
      setPersonStats(response.data);
      console.log('✅ Person stats loaded:', response.data);
      
    } catch (error) {
      console.error('❌ Error loading person stats:', error);
      setPersonStats({
        total_persons: 0,
        missing_persons: 0,
        wanted_persons: 0,
        found_persons: 0
      });
    }
  };

  const savePerson = async () => {
    if (!personFormData.first_name || !personFormData.last_name) {
      Alert.alert('⚠️ Fehler', 'Bitte füllen Sie Vor- und Nachname aus');
      return;
    }

    setSavingPerson(true);

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const personData = {
        ...personFormData,
        age: personFormData.age ? parseInt(personFormData.age) : null
      };

      if (editingPerson) {
        // Update existing person
        console.log('📝 Updating person:', editingPerson.id);
        await axios.put(`${API_URL}/api/persons/${editingPerson.id}`, personData, config);
        Alert.alert('✅ Erfolg', 'Person wurde erfolgreich aktualisiert!');
      } else {
        // Create new person
        console.log('📝 Creating new person');
        await axios.post(`${API_URL}/api/persons`, personData, config);
        Alert.alert('✅ Erfolg', 'Person wurde erfolgreich hinzugefügt!');
      }

      setShowPersonModal(false);
      setEditingPerson(null);
      setPersonFormData({
        first_name: '',
        last_name: '',
        address: '',
        age: '',
        birth_date: '',
        status: 'vermisst',
        description: '',
        last_seen_location: '',
        last_seen_date: '',
        contact_info: '',
        case_number: '',
        priority: 'medium',
        photo: ''
      });
      
      // Reload data
      await loadPersons();
      await loadPersonStats();

    } catch (error) {
      console.error('❌ Error saving person:', error);
      Alert.alert('❌ Fehler', 'Person konnte nicht gespeichert werden');
    } finally {
      setSavingPerson(false);
    }
  };

  const deletePerson = async (personId, personName) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('🗑️ Lösche Person:', personId, personName);
      await axios.delete(`${API_URL}/api/persons/${personId}`, config);
      
      // Mobile-kompatible Erfolgsmeldung
      Alert.alert('✅ Erfolg', `${personName} wurde erfolgreich archiviert!`);
      await loadPersons();
      await loadPersonStats();
      
    } catch (error) {
      console.error('❌ Person delete error:', error);
      // Mobile-kompatible Fehlermeldung
      Alert.alert('❌ Fehler', `Person konnte nicht archiviert werden.\nFehler: ${error.message}`);
    }
  };

  const createNewPerson = () => {
    setEditingPerson(null);
    setPersonFormData({
      first_name: '',
      last_name: '',
      address: '',
      age: '',
      birth_date: '',
      status: 'vermisst',
      description: '',
      last_seen_location: '',
      last_seen_date: '',
      contact_info: '',
      case_number: '',
      priority: 'medium',
      photo: ''
    });
    setShowPersonModal(true);
  };

  const editPerson = (person) => {
    setEditingPerson(person);
    setPersonFormData({
      first_name: person.first_name,
      last_name: person.last_name,
      address: person.address || '',
      age: person.age ? person.age.toString() : '',
      birth_date: person.birth_date || '',
      status: person.status || 'vermisst',
      description: person.description || '',
      last_seen_location: person.last_seen_location || '',
      last_seen_date: person.last_seen_date || '',
      contact_info: person.contact_info || '',
      case_number: person.case_number || '',
      priority: person.priority || 'medium',
      photo: person.photo || ''
    });
    setShowPersonModal(true);
  };

  // Vorfälle-Management Funktionen
  const loadAllIncidents = async () => {
    setIncidentsLoading(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('🚨 Loading all incidents...');
      const response = await axios.get(`${API_URL}/api/incidents`, config);
      console.log('✅ All incidents loaded:', response.data.length);
      setIncidents(response.data);
      
    } catch (error) {
      console.error('❌ Error loading incidents:', error);
      setIncidents([]);
    } finally {
      setIncidentsLoading(false);
    }
  };

  const deleteIncident = async (incidentId, incidentTitle) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('🗑️ Lösche Vorfall:', incidentId, incidentTitle);
      await axios.delete(`${API_URL}/api/incidents/${incidentId}`, config);
      
      Alert.alert('✅ Erfolg', `Vorfall "${incidentTitle}" wurde erfolgreich gelöscht!`);
      await loadAllIncidents();
      await loadData(); // Home-Statistiken aktualisieren
      
    } catch (error) {
      console.error('❌ Incident delete error:', error);
      Alert.alert('❌ Fehler', `Vorfall konnte nicht gelöscht werden.\nFehler: ${error.message}`);
    }
  };

  const completeIncident = async (incidentId, incidentTitle) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('✅ Schließe Vorfall ab:', incidentId, incidentTitle);
      await axios.put(`${API_URL}/api/incidents/${incidentId}/complete`, {}, config);
      
      Alert.alert('✅ Erfolg', `Vorfall "${incidentTitle}" wurde abgeschlossen und archiviert!`);
      await loadAllIncidents();
      await loadData();
      
    } catch (error) {
      console.error('❌ Incident complete error:', error);
      Alert.alert('❌ Fehler', `Vorfall konnte nicht abgeschlossen werden.\nFehler: ${error.message}`);
    }
  };

  const assignIncidentToSelf = async (incidentId, incidentTitle) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('👤 Nehme Vorfall an:', incidentId, incidentTitle);
      
      const updateData = {
        assigned_to: user?.id,
        assigned_to_name: user?.username,
        assigned_at: new Date().toISOString(),
        status: 'in_progress'
      };
      
      await axios.put(`${API_URL}/api/incidents/${incidentId}`, updateData, config);
      
      Alert.alert(`✅ Erfolg\n\nVorfall "${incidentTitle}" wurde Ihnen zugewiesen und ist nun in Bearbeitung!`);
      
      // Reload data to reflect changes - verbesserte Fehlerbehandlung
      try {
        if (typeof loadAllIncidents === 'function') {
          await loadAllIncidents();
        }
      } catch (e) {
        console.log('loadAllIncidents Fehler:', e);
      }
      
      try {
        if (typeof loadData === 'function') {
          await loadData();
        }
      } catch (e) {
        console.log('loadData Fehler:', e);
      }
      
      // Update the selected incident in the modal
      if (selectedIncident && selectedIncident.id === incidentId) {
        setSelectedIncident(prev => ({
          ...prev,
          assigned_to: user?.id,
          assigned_to_name: user?.username,
          assigned_at: new Date().toISOString(),
          status: 'in_progress'
        }));
      }
      
    } catch (error) {
      console.error('❌ Incident assign error:', error);
      
      let errorMsg = 'Vorfall konnte nicht angenommen werden.';
      if (error.response?.status === 404) {
        errorMsg = 'Vorfall nicht gefunden.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMsg = error.response.data.message;
      }
      
      Alert.alert(`❌ Fehler\n\n${errorMsg}`);
    }
  };

  // Update Incident Status Function
  const updateIncidentStatus = async (incidentId, newStatus, incidentTitle) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log(`🔄 Update Incident Status: ${incidentId} -> ${newStatus}`);
      
      const updateData = {
        status: newStatus
      };
      
      console.log('🔄 Sending update data:', updateData);
      
      await axios.put(`${API_URL}/api/incidents/${incidentId}`, updateData, config);
      
      const statusText = {
        'in_progress': 'IN BEARBEITUNG',
        'completed': 'ABGESCHLOSSEN', 
        'open': 'OFFEN'
      }[newStatus] || newStatus.toUpperCase();
      
      Alert.alert(`✅ Erfolg\n\nVorfall "${incidentTitle}" wurde auf "${statusText}" gesetzt!`);
      
      // Reload incidents
      if (typeof loadAllIncidents === 'function') {
        await loadAllIncidents();
      }
      if (typeof loadData === 'function') {
        await loadData();
      }
      
      // Update selected incident if it's currently shown
      if (selectedIncident && selectedIncident.id === incidentId) {
        setSelectedIncident(prev => ({
          ...prev,
          status: newStatus
        }));
      }
      
    } catch (error) {
      console.error('❌ Incident status update error:', error);
      console.error('❌ Response data:', error.response?.data);
      
      let errorMsg = 'Status konnte nicht aktualisiert werden.';
      if (error.response?.status === 422) {
        errorMsg = 'Ungültige Daten. ' + (error.response?.data?.detail || 'Bitte versuchen Sie es erneut.');
      } else if (error.response?.status === 404) {
        errorMsg = 'Vorfall nicht gefunden.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMsg = error.response.data.message;
      }
      
      Alert.alert(`❌ Fehler\n\n${errorMsg}`);
    }
  };

  // Image picker functions for incidents
  const pickImageForIncident = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📸 Berechtigung erforderlich', 'Berechtigung für Galerie-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setIncidentFormData({
          ...incidentFormData,
          photo: base64Image
        });
        console.log('📸 Incident photo selected');
      }
    } catch (error) {
      console.error('❌ Image picker error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Auswählen des Bildes');
    }
  };

  const takePhotoForIncident = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📷 Berechtigung erforderlich', 'Berechtigung für Kamera-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setIncidentFormData({
          ...incidentFormData,
          photo: base64Image
        });
        console.log('📷 Incident photo taken');
      }
    } catch (error) {
      console.error('❌ Camera error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Aufnehmen des Fotos');
    }
  };

  // Image picker functions for users (profile photos)
  const pickImageForUser = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📸 Berechtigung erforderlich', 'Berechtigung für Galerie-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        return base64Image;
      }
    } catch (error) {
      console.error('❌ Image picker error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Auswählen des Bildes');
    }
    return null;
  };

  const takePhotoForUser = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📷 Berechtigung erforderlich', 'Berechtigung für Kamera-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        return base64Image;
      }
    } catch (error) {
      console.error('❌ Camera error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Aufnehmen des Fotos');
    }
    return null;
  };

  // Image picker functions for persons
  const pickImageForPerson = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📸 Berechtigung erforderlich', 'Berechtigung für Kamera-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setPersonFormData({
          ...personFormData,
          photo: base64Image
        });
        console.log('📸 Person photo selected');
      }
    } catch (error) {
      console.error('❌ Image picker error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Auswählen des Bildes');
    }
  };

  const takePhotoForPerson = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📷 Berechtigung erforderlich', 'Berechtigung für Kamera-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setPersonFormData({
          ...personFormData,
          photo: base64Image
        });
        console.log('📷 Person photo taken');
      }
    } catch (error) {
      console.error('❌ Camera error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Aufnehmen des Fotos');
    }
  };

  // Admin Settings Functions
  // Neue Admin-Funktionen
  // ✅ NEU: Load sick leave for admin
  const loadPendingSickLeave = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/sick-leave`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        console.log('🏥 Admin loaded sick leave:', data);
        
        // Nur PENDING Krankmeldungen anzeigen (bearbeitete ausblenden)
        const pendingOnly = data.filter(sickLeave => sickLeave.status === 'pending');
        console.log('🏥 Showing pending sick leave only:', pendingOnly.length, 'of', data.length);
        setPendingSickLeave(pendingOnly || []);
      } else {
        console.error('❌ Fehler beim Laden der Krankmeldungen');
        setPendingSickLeave([]);
      }
    } catch (error) {
      console.error('❌ Network error loading sick leave:', error);
      setPendingSickLeave([]);
    }
  };

  // Load my personal sick leave
  const loadMySickLeave = async () => {
    try {
      const response = await fetch(`${API_URL}/api/sick-leave`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        console.log('🏥 Loaded my sick leave:', data);
        setPendingSickLeave(data || []); // Für persönliche Ansicht alle anzeigen
      } else {
        console.error('❌ Fehler beim Laden meiner Krankmeldungen');
        setPendingSickLeave([]);
      }
    } catch (error) {
      console.error('❌ Network error loading my sick leave:', error);
      setPendingSickLeave([]);
    }
  };

  const loadPendingVacations = async () => {
    try {
      // ✅ FIX: Nur PENDING Urlaubsanträge für Admin laden (keine bearbeiteten)
      const response = await fetch(`${API_URL}/api/admin/vacations`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        console.log('📅 Loaded all vacations:', data);
        
        // ✅ FIX: Nur PENDING Urlaubsanträge anzeigen (bearbeitete ausblenden)
        const pendingOnly = data.filter(vacation => vacation.status === 'pending');
        console.log('📅 Showing pending vacations only:', pendingOnly.length, 'of', data.length);
        setPendingVacations(pendingOnly || []);
      } else {
        console.error('❌ Fehler beim Laden der Urlaubsanträge');
        setPendingVacations([]);
      }
    } catch (error) {
      console.error('❌ Network error loading vacations:', error);
      setPendingVacations([]);
    }
  };

  // ✅ FIX: Load my personal vacations (separate from admin)
  const loadMyVacations = async () => {
    try {
      const response = await fetch(`${API_URL}/api/vacations`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        console.log('📅 Loaded my personal vacations:', data);
        // ✅ FIX: Use separate state for personal vacations
        setMyVacations(data || []); // Use different state than pendingVacations
      } else {
        console.error('❌ Fehler beim Laden meiner Urlaubsanträge');
        setMyVacations([]);
      }
    } catch (error) {
      console.error('❌ Network error loading my vacations:', error);
      setMyVacations([]);
    }
  };

  const loadAttendanceList = async () => {
    try {
      const response = await fetch(`${API_URL}/admin/attendance`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setAttendanceList(data);
      }
    } catch (error) {
      console.error('Fehler beim Laden der Anwesenheitsliste:', error);
    }
  };

  const loadTeamStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/admin/team-status`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setTeamStatusList(data);
      }
    } catch (error) {
      console.error('Fehler beim Laden des Team-Status:', error);
    }
  };

  const handleVacationApproval = async (vacationId, action, reason) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/vacations/${vacationId}/approve`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action, reason })
      });
      
      if (response.ok) {
        Alert.alert('✅ Erfolg', `Urlaubsantrag wurde ${action === 'approve' ? 'genehmigt' : 'abgelehnt'}`);
        
        // ✅ FIX: Erst den bearbeiteten Antrag aus der UI-Liste entfernen
        setPendingVacations(prev => prev.filter(vacation => vacation.id !== vacationId));
        
        // ✅ FIX: Dann Liste neu laden um sicherzustellen, dass keine bearbeiteten Anträge erscheinen
        setTimeout(async () => {
          await loadPendingVacations();
        }, 500); // Kleine Verzögerung für bessere UX
        
      } else {
        const error = await response.json();
        Alert.alert('❌ Fehler', error.detail || 'Fehler beim Bearbeiten des Antrags');
      }
    } catch (error) {
      console.error('Fehler bei Urlaubsgenehmigung:', error);
      Alert.alert('❌ Fehler', 'Netzwerkfehler beim Bearbeiten des Antrags');
    }
  };

  const handleVacationRejection = async () => {
    if (!rejectionReason.trim()) {
      Alert.alert('❌ Fehler', 'Bitte geben Sie einen Grund für die Ablehnung an.');
      return;
    }
    
    await handleVacationApproval(rejectionVacationId, 'reject', rejectionReason);
    
    // Reset modal state
    setShowRejectionModal(false);
    setRejectionVacationId(null);
    setRejectionReason('');
  };

  const updateTeamStatus = async (teamId, newStatus) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/teams/${teamId}/status`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      });
      
      if (response.ok) {
        Alert.alert('✅ Erfolg', `Team-Status auf "${newStatus}" geändert`);
        loadTeamStatus();
      } else {
        Alert.alert('❌ Fehler', 'Fehler beim Ändern des Team-Status');
      }
    } catch (error) {
      console.error('Fehler bei Team-Status-Update:', error);
      Alert.alert('❌ Fehler', 'Netzwerkfehler');
    }
  };

  const getTeamStatusColor = (status) => {
    switch (status) {
      case 'Einsatzbereit': return colors.success;
      case 'Im Einsatz': return colors.warning;
      case 'Pause': return colors.info;
      case 'Nicht verfügbar': return colors.error;
      default: return colors.textMuted;
    }
  };

  const getTeamStatusIcon = (status) => {
    switch (status) {
      case 'Einsatzbereit': return '✅';
      case 'Im Einsatz': return '🚨';
      case 'Pause': return '⏸️';
      case 'Nicht verfügbar': return '❌';
      default: return '❓';
    }
  };

  const createNewTeam = async () => {
    if (!newTeamData.name.trim()) {
      Alert.alert('❌ Fehler', 'Team-Name ist erforderlich');
      return;
    }

    try {
      const teamData = {
        name: newTeamData.name.trim(),
        description: newTeamData.description.trim(),
        district: newTeamData.district.trim(),
        max_members: newTeamData.max_members,
        status: 'Einsatzbereit',
        members: newTeamData.selectedMembers.map(member => ({
          id: member.id,
          username: member.username,
          role: member.role,
          department: member.department
        }))
      };

      const response = await fetch(`${API_URL}/api/admin/teams`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(teamData)
      });
      
      if (response.ok) {
        Alert.alert('✅ Erfolg', `Team "${newTeamData.name}" wurde erfolgreich erstellt mit ${newTeamData.selectedMembers.length} Mitgliedern!`);
        
        // Reset form and close modal
        setNewTeamData({ name: '', description: '', district: '', max_members: 6, selectedMembers: [] });
        setShowAddTeamModal(false);
        setAvailableUsers([]);
        
        // Reload team data
        await loadTeamStatus();
      } else {
        const errorData = await response.json();
        Alert.alert('❌ Fehler', errorData.detail || 'Team konnte nicht erstellt werden');
      }
      
    } catch (error) {
      console.error('Error creating team:', error);
      Alert.alert('❌ Fehler', 'Netzwerkfehler beim Erstellen des Teams');
    }
  };

  const loadUserOverview = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const users = await response.json();
        console.log('🔍 Raw users data:', users);
        
        // Zeige Benutzerdaten direkt an - ohne zusätzliche API-Calls
        const enhancedUsers = users.map((user) => {
          return {
            ...user,
            teamName: user.patrol_team || 'Nicht zugewiesen',
            districtName: user.assigned_district || 'Nicht zugewiesen',
            phone: user.phone || 'Nicht angegeben',
            service_number: user.service_number || 'Nicht angegeben'
          };
        });
        
        console.log('✅ Enhanced users:', enhancedUsers);
        setUserOverviewList(enhancedUsers);
      }
    } catch (error) {
      console.error('Fehler beim Laden der Benutzerübersicht:', error);
      setUserOverviewList([]);
    }
  };

  const saveAdminSettings = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log('⚙️ Saving admin settings:', adminSettingsData);
      
      // Filter out empty values
      const updateData = Object.fromEntries(
        Object.entries(adminSettingsData).filter(([key, value]) => value !== '')
      );
      
      const response = await axios.put(`${API_URL}/api/admin/app/config`, updateData, config);
      
      // Update local app config
      setAppConfig(response.data);
      
      // Reset form
      setAdminSettingsData({
        app_name: '',
        app_subtitle: '',
        app_icon: '',
        organization_name: '',
        primary_color: '',
        secondary_color: ''
      });
      
      Alert.alert('✅ Erfolg\n\nApp-Einstellungen wurden erfolgreich gespeichert!');
      setShowAdminSettingsModal(false);
      
    } catch (error) {
      console.error('❌ Admin settings save error:', error);
      let errorMsg = 'Einstellungen konnten nicht gespeichert werden.';
      if (error.response?.status === 403) {
        errorMsg = 'Keine Berechtigung. Nur Administratoren können App-Einstellungen ändern.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      }
      Alert.alert(`❌ Fehler\n\n${errorMsg}`);
    }
  };

  const pickIconForApp = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert('📸 Berechtigung erforderlich', 'Berechtigung für Galerie-Zugriff erforderlich');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setAdminSettingsData({
          ...adminSettingsData,
          app_icon: base64Image
        });
        console.log('📱 App icon selected');
      }
    } catch (error) {
      console.error('❌ App icon picker error:', error);
      Alert.alert('❌ Fehler', 'Fehler beim Auswählen des App-Icons');
    }
  };

  // Report Status Update Functions - FIXED for 422 error
  const updateReportStatus = async (reportId, newStatus, reportTitle) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log(`📊 Update Report Status: ${reportId} -> ${newStatus}`);
      
      // Get current report data first
      const currentReport = reports.find(r => r.id === reportId) || selectedReport;
      
      // Send complete report data with updated status
      const updateData = {
        title: currentReport?.title || reportTitle,
        content: currentReport?.content || '',
        shift_date: currentReport?.shift_date || new Date().toISOString().split('T')[0],
        status: newStatus
      };
      
      console.log('📊 Sending update data:', updateData);
      
      await axios.put(`${API_URL}/api/reports/${reportId}`, updateData, config);
      
      const statusText = {
        'in_progress': 'IN BEARBEITUNG',
        'completed': 'ABGESCHLOSSEN', 
        'archived': 'ARCHIVIERT'
      }[newStatus] || newStatus.toUpperCase();
      
      Alert.alert('✅ Erfolg', `Bericht "${reportTitle}" wurde auf "${statusText}" gesetzt!`);
      
      // Reload reports - verbesserte Fehlerbehandlung
      try {
        if (typeof loadReports === 'function') {
          await loadReports();
        }
      } catch (e) {
        console.log('loadReports Fehler:', e);
      }
      
      // Update selected report if it's currently shown
      if (selectedReport && selectedReport.id === reportId) {
        setSelectedReport(prev => ({
          ...prev,
          status: newStatus
        }));
      }
      
    } catch (error) {
      console.error('❌ Report status update error:', error);
      console.error('❌ Response data:', error.response?.data);
      
      let errorMsg = 'Status konnte nicht aktualisiert werden.';
      if (error.response?.status === 422) {
        errorMsg = 'Ungültige Daten. ' + (error.response?.data?.detail || 'Bitte versuchen Sie es erneut.');
      } else if (error.response?.status === 404) {
        errorMsg = 'Bericht nicht gefunden.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMsg = error.response.data.message;
      }
      
      Alert.alert('❌ Fehler', errorMsg);
    }
  };

  // Person Status Update Function
  const updatePersonStatus = async (personId, newStatus, personName) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      console.log(`👤 Update Person Status: ${personId} -> ${newStatus}`);
      
      // Get current person data first
      const currentPerson = persons.find(p => p.id === personId) || selectedPerson;
      
      // Send complete person data with updated status
      const updateData = {
        first_name: currentPerson?.first_name || '',
        last_name: currentPerson?.last_name || '',
        address: currentPerson?.address || '',
        age: currentPerson?.age || null,
        birth_date: currentPerson?.birth_date || '',
        status: newStatus,
        description: currentPerson?.description || '',
        last_seen_location: currentPerson?.last_seen_location || '',
        last_seen_date: currentPerson?.last_seen_date || '',
        contact_info: currentPerson?.contact_info || '',
        case_number: currentPerson?.case_number || '',
        priority: currentPerson?.priority || 'medium',
        photo: currentPerson?.photo || ''
      };
      
      console.log('👤 Sending update data:', updateData);
      
      await axios.put(`${API_URL}/api/persons/${personId}`, updateData, config);
      
      const statusText = {
        'gefunden': 'GEFUNDEN',
        'erledigt': 'ERLEDIGT', 
        'vermisst': 'VERMISST',
        'gesucht': 'GESUCHT'
      }[newStatus] || newStatus.toUpperCase();
      
      // Close the modal first
      setShowPersonDetailModal(false);
      
      // Show success message
      Alert.alert(`✅ Erfolg\n\nPerson "${personName}" wurde auf "${statusText}" gesetzt!`);
      
      // Reload persons data
      await loadPersons();
      await loadPersonStats();
      
    } catch (error) {
      console.error('❌ Person status update error:', error);
      console.error('❌ Response data:', error.response?.data);
      
      let errorMsg = 'Status konnte nicht aktualisiert werden.';
      if (error.response?.status === 422) {
        errorMsg = 'Ungültige Daten. ' + (error.response?.data?.detail || 'Bitte versuchen Sie es erneut.');
      } else if (error.response?.status === 404) {
        errorMsg = 'Person nicht gefunden.';
      } else if (error.response?.data?.detail) {
        errorMsg = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMsg = error.response.data.message;
      }
      
      Alert.alert(`❌ Fehler\n\n${errorMsg}`);
    }
  };

  const showIncidentOnMap = (incident) => {
    setSelectedIncident(incident);
    setShowIncidentMap(true);
  };

  // Submit Incident Function
  // Submit incident form
  const submitIncidentForm = async () => {
    setSendingMessage(true);
    try {
      await submitIncident();
    } catch (error) {
      console.error('❌ Submit error:', error);
    } finally {
      setSendingMessage(false);
    }
  };

  const submitIncident = async () => {
    // Validation
    if (!incidentFormData.title.trim()) {
      Alert.alert('❌ Fehler\n\nBitte geben Sie einen Vorfall-Titel ein.');
      return;
    }
    
    if (!incidentFormData.description.trim()) {
      Alert.alert('❌ Fehler\n\nBitte geben Sie eine Beschreibung ein.');
      return;
    }
    
    if (!incidentFormData.location.trim()) {
      Alert.alert('❌ Fehler\n\nBitte geben Sie einen Standort ein.');
      return;
    }

    setSubmittingIncident(true);
    
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const incidentData = {
        title: incidentFormData.title.trim(),
        description: incidentFormData.description.trim(),
        status: 'open',
        priority: incidentFormData.priority,
        location: incidentFormData.coordinates ? {
          lat: incidentFormData.coordinates.lat,
          lng: incidentFormData.coordinates.lng,
          accuracy: incidentFormData.coordinates.accuracy,
          isRealGPS: true
        } : {
          // NUR wenn kein GPS - dann NULL senden, NICHT Standard-Koordinaten!
          lat: null,
          lng: null,
          isRealGPS: false,
          error: 'GPS nicht verfügbar - manuelle Adresse erforderlich'
        },
        address: incidentFormData.location.trim(),
        images: incidentFormData.photo ? [incidentFormData.photo] : []
      };

      console.log('📤 Submitting incident with GPS:', {
        title: incidentData.title,
        coordinates: incidentData.location,
        hasRealGPS: !!incidentFormData.coordinates,
        formCoordinates: incidentFormData.coordinates
      });
      
      const response = await axios.post(`${API_URL}/api/incidents`, incidentData, config);
      
      console.log('✅ Incident submitted successfully:', response.data);
      
      Alert.alert(`✅ Vorfall gemeldet!\n\n"${incidentFormData.title}" wurde erfolgreich gemeldet.`);
      
      // Reset form
      setIncidentFormData({
        title: '',
        description: '',
        location: '',
        coordinates: null,
        priority: 'medium',
        incident_type: 'general',
        photo: ''
      });
      
      // Refresh incidents list
      loadData();
      
    } catch (error) {
      console.error('❌ Incident submission error:', error);
      console.error('❌ Error response:', error.response);
      console.error('❌ Error data:', error.response?.data);
      
      let errorMessage = 'Unbekannter Fehler';
      if (error.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      } else if (typeof error === 'object') {
        errorMessage = JSON.stringify(error);
      }
      
      Alert.alert(`❌ Fehler beim Melden\n\nVorfall konnte nicht gemeldet werden.\nFehler: ${errorMessage}`);
    } finally {
      setSubmittingIncident(false);
    }
  };

  // Private Messaging Functions
  const sendPrivateMessage = async () => {
    if (!privateMessage.trim() || !selectedRecipient) return;

    setSendingPrivateMessage(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: privateMessage,
        recipient_id: selectedRecipient.id,
        channel: "private",
        message_type: "text"
      };

      await axios.post(`${API_URL}/api/messages`, messageData, config);
      
      // Benachrichtigung erstellen
      await createNotification(
        selectedRecipient.id,
        `📩 Private Nachricht von ${user.username}`,
        privateMessage.substring(0, 100) + (privateMessage.length > 100 ? '...' : ''),
        'private_message'
      );

      Alert.alert(`✅ Nachricht gesendet\n\nNachricht an ${selectedRecipient.username} erfolgreich gesendet!`);
      setPrivateMessage('');
      setShowPrivateMessageModal(false);
      
      // Nachrichten-Übersicht aktualisieren
      await loadRecentMessages();

    } catch (error) {
      console.error('❌ Private message error:', error);
      Alert.alert(`❌ Fehler\n\nNachricht konnte nicht gesendet werden.`);
    } finally {
      setSendingPrivateMessage(false);
    }
  };

  const openPrivateMessage = (recipient) => {
    setSelectedRecipient(recipient);
    setPrivateMessage('');
    setShowPrivateMessageModal(true);
  };

  // Open all incidents modal function
  const openAllIncidentsModal = () => {
    console.log('🚨 Opening all incidents modal');
    setShowAllIncidentsModal(true);
  };

  // Load recent messages for current user (only recent for overview)
  const loadRecentMessages = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log('💬 Loading recent messages...');
      const response = await axios.get(`${API_URL}/api/messages/private`, config);
      console.log('✅ All messages loaded:', response.data.length);
      
      // Für Übersicht: nur die neueste Nachricht
      const latestMessage = response.data.length > 0 ? [response.data[0]] : [];
      setRecentMessages(latestMessage);
      
      // Alle Nachrichten für das Detail-Modal speichern
      setAllMessages(response.data);
      
    } catch (error) {
      console.error('❌ Error loading messages:', error);
      // Fallback: load all messages if unread_only fails
      try {
        const fallbackConfig = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
        const fallbackResponse = await axios.get(`${API_URL}/api/messages/private`, fallbackConfig);
        // Filter for recent messages (last 24 hours)
        const recent = fallbackResponse.data.filter(msg => {
          const msgDate = new Date(msg.created_at);
          const now = new Date();
          const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
          return msgDate > dayAgo;
        });
        const latestMessage = recent.length > 0 ? [recent[0]] : [];
        setRecentMessages(latestMessage);
        setAllMessages(recent);
      } catch (fallbackError) {
        setRecentMessages([]);
        setAllMessages([]);
      }
    }
  };

  // Open all messages modal
  const openAllMessagesModal = () => {
    loadAllMessages(); // Refresh all messages
    setShowAllMessagesModal(true);
  };

  // Load all messages
  const loadAllMessages = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log('💬 Loading all messages...');
      const response = await axios.get(`${API_URL}/api/messages/private`, config);
      console.log('✅ All messages loaded:', response.data.length);
      setAllMessages(response.data);
      
    } catch (error) {
      console.error('❌ Error loading all messages:', error);
      setAllMessages([]);
    }
  };

  // Load chat list (unique conversations - both sent and received)
  const loadChatList = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const response = await axios.get(`${API_URL}/api/messages/private`, config);
      
      // Group messages by conversation partner (both directions)
      const chatsMap = {};
      response.data.forEach(message => {
        let chatPartnerId, chatPartnerName;
        
        // Determine conversation partner
        if (message.sender_id === user.id) {
          // Message sent by current user
          chatPartnerId = message.recipient_id;
          chatPartnerName = message.recipient_name || 'Unbekannt';
        } else {
          // Message received by current user
          chatPartnerId = message.sender_id;
          chatPartnerName = message.sender_name || 'Unbekannt';
        }
        
        if (!chatsMap[chatPartnerId]) {
          chatsMap[chatPartnerId] = {
            id: chatPartnerId,
            name: chatPartnerName,
            lastMessage: message.content,
            lastMessageTime: message.created_at || message.timestamp,
            unreadCount: 0
          };
        }
        
        // Update with most recent message
        if (new Date(message.created_at || message.timestamp) > new Date(chatsMap[chatPartnerId].lastMessageTime)) {
          chatsMap[chatPartnerId].lastMessage = message.content;
          chatsMap[chatPartnerId].lastMessageTime = message.created_at || message.timestamp;
          
          // Show if message was sent by current user
          if (message.sender_id === user.id) {
            chatsMap[chatPartnerId].lastMessage = `Sie: ${message.content}`;
          }
        }
      });

      const chatListArray = Object.values(chatsMap).sort((a, b) => 
        new Date(b.lastMessageTime) - new Date(a.lastMessageTime)
      );
      
      setChatList(chatListArray);
      console.log('✅ Chat-Liste aktualisiert:', chatListArray.length, 'Unterhaltungen');
      
    } catch (error) {
      console.error('❌ Error loading chat list:', error);
      setChatList([]);
    }
  };

  // Load messages for specific chat (with real-time updates)
  const loadChatMessages = async (userId) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const response = await axios.get(`${API_URL}/api/messages/private`, config);
      
      console.log('🔍 All private messages:', response.data);
      console.log('🔍 Current user ID:', user.id);
      console.log('🔍 Chat partner ID:', userId);
      
      // Filter messages for this specific conversation (both directions)
      const chatMessages = response.data
        .filter(msg => {
          const isToMe = (msg.sender_id === userId && msg.recipient_id === user.id);
          const isFromMe = (msg.sender_id === user.id && msg.recipient_id === userId);
          const match = isToMe || isFromMe;
          
          console.log('🔍 Message:', msg.content, 'Sender:', msg.sender_id, 'Recipient:', msg.recipient_id, 'IsToMe:', isToMe, 'IsFromMe:', isFromMe, 'Match:', match);
          
          return match;
        })
        .sort((a, b) => new Date(a.created_at || a.timestamp) - new Date(b.created_at || b.timestamp));
      
      console.log('✅ Filtered chat messages:', chatMessages);
      setChatMessages(chatMessages);
      
    } catch (error) {
      console.error('❌ Error loading chat messages:', error);
      setChatMessages([]);
    }
  };

  // Auto-refresh messages every 3 seconds for real-time updates
  useEffect(() => {
    if (selectedChatUser) {
      const interval = setInterval(() => {
        loadChatMessages(selectedChatUser.id);
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [selectedChatUser]);

  // Auto-refresh channel messages every 5 seconds
  useEffect(() => {
    if (selectedChannel && selectedChannel !== 'private') {
      const interval = setInterval(() => {
        loadChannelMessages(selectedChannel);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [selectedChannel]);

  // Send new message in chat (Private Chat)
  const sendPrivateChatMessage = async () => {
    if (!newMessage.trim() || !selectedChatUser) return;

    const tempMessage = {
      id: 'temp_' + Date.now(),
      content: newMessage,
      sender_id: user.id,
      sender_name: user.username,
      recipient_id: selectedChatUser.id,
      created_at: new Date().toISOString(),
      timestamp: new Date().toISOString()
    };

    // Add message immediately to UI (optimistic update)
    setChatMessages(prev => [...prev, tempMessage]);
    const messageToSend = newMessage;
    setNewMessage('');

    setSendingPrivateMessage(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: messageToSend,
        recipient_id: selectedChatUser.id,
        channel: "private",
        message_type: "text"
      };

      const response = await axios.post(`${API_URL}/api/messages`, messageData, config);
      
      // Replace temp message with real message
      setChatMessages(prev => 
        prev.map(msg => 
          msg.id === tempMessage.id ? { ...response.data, ...messageData } : msg
        )
      );

      // Create notification
      try {
        await axios.post(`${API_URL}/api/notifications`, {
          recipient_id: selectedChatUser.id,
          title: `📩 Nachricht von ${user.username}`,
          content: messageToSend.substring(0, 100) + (messageToSend.length > 100 ? '...' : ''),
          notification_type: 'private_message'
        }, config);
      } catch (notifError) {
        console.log('⚠️ Notification failed, but message sent');
      }

      // Refresh lists in background
      await loadChatList();
      await loadRecentMessages();
      
      console.log('✅ Nachricht gesendet und Listen aktualisiert');
      
    } catch (error) {
      console.error('❌ Send message error:', error);
      // Remove temp message on error
      setChatMessages(prev => prev.filter(msg => msg.id !== tempMessage.id));
      setNewMessage(messageToSend); // Restore message
      Alert.alert('❌ Fehler', 'Nachricht konnte nicht gesendet werden.');
    } finally {
      setSendingPrivateMessage(false);
    }
  };

  // Send chat reply
  const sendChatReply = async () => {
    if (!chatReply.trim() || !selectedChat) return;

    setSendingPrivateMessage(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: chatReply,
        recipient_id: selectedChat.sender_id,
        channel: "private",
        message_type: "text"
      };

      await axios.post(`${API_URL}/api/messages`, messageData, config);
      
      // Benachrichtigung erstellen
      await createNotification(
        selectedChat.sender_id,
        `📩 Antwort von ${user.username}`,
        chatReply.substring(0, 100) + (chatReply.length > 100 ? '...' : ''),
        'private_message'
      );

      Alert.alert(`✅ Antwort gesendet\n\nAntwort erfolgreich gesendet!`);
      setChatReply('');
      setShowChatModal(false);
      await loadRecentMessages(); // Reload messages
      
    } catch (error) {
      console.error('❌ Chat reply error:', error);
      Alert.alert(`❌ Fehler\n\nAntwort konnte nicht gesendet werden.`);
    } finally {
      setSendingPrivateMessage(false);
    }
  };

  // Send message to channel
  const sendChannelMessage = async (channelId) => {
    if (!newMessage.trim()) return;

    const tempMessage = {
      id: 'temp_' + Date.now(),
      content: newMessage,
      sender_id: user.id,
      sender_name: user.username,
      channel: channelId,
      created_at: new Date().toISOString(),
      timestamp: new Date().toISOString()
    };

    // Add message immediately to UI (optimistic update)
    setChannelMessages(prev => ({
      ...prev,
      [channelId]: [...(prev[channelId] || []), tempMessage]
    }));

    const messageToSend = newMessage;
    setNewMessage('');

    setSendingPrivateMessage(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: messageToSend,
        channel: channelId,
        message_type: "text"
      };

      const response = await axios.post(`${API_URL}/api/messages`, messageData, config);
      
      // Replace temp message with real message
      setChannelMessages(prev => ({
        ...prev,
        [channelId]: prev[channelId].map(msg => 
          msg.id === tempMessage.id ? { ...response.data, ...messageData } : msg
        )
      }));

      console.log('✅ Channel message sent:', channelId);
      
    } catch (error) {
      console.error('❌ Send channel message error:', error);
      // Remove temp message on error
      setChannelMessages(prev => ({
        ...prev,
        [channelId]: prev[channelId].filter(msg => msg.id !== tempMessage.id)
      }));
      setNewMessage(messageToSend); // Restore message
      Alert.alert('❌ Fehler', 'Nachricht konnte nicht gesendet werden.');
    } finally {
      setSendingPrivateMessage(false);
    }
  };

  // Professional Chat System Functions
  const loadChannelMessages = async (channel) => {
    try {
      const response = await fetch(`${API_URL}/api/messages?channel=${channel}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const messages = await response.json();
        console.log(`📩 ${messages.length} Nachrichten geladen für Channel: ${channel}`);
        
        // Sortiere Nachrichten nach Zeitstempel (älteste zuerst, neueste unten)
        const sortedMessages = messages.sort((a, b) => {
          const dateA = new Date(a.timestamp || a.created_at);
          const dateB = new Date(b.timestamp || b.created_at);
          return dateA - dateB;
        });
        
        setCurrentChannelMessages(sortedMessages);
        
        // Update channel message counts
        setChannelMessages(prev => ({
          ...prev,
          [channel]: sortedMessages
        }));
        
        // Auto-scroll zum Ende nach kurzer Verzögerung
        setTimeout(() => {
          if (chatScrollViewRef) {
            chatScrollViewRef.scrollToEnd({ animated: true });
          }
        }, 200);
      }
    } catch (error) {
      console.error('❌ Fehler beim Laden der Nachrichten:', error);
    }
  };

  const sendChatMessage = async () => {
    if (!newMessage.trim() || sendingMessage) return;
    
    setSendingMessage(true);
    try {
      const response = await fetch(`${API_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          content: newMessage.trim(),
          channel: selectedChannel,
          sender_id: user.id,
          sender_name: user.username,
          timestamp: new Date().toISOString()
        })
      });

      if (response.ok) {
        setNewMessage('');
        // Lade Nachrichten neu um die neue Nachricht zu zeigen
        await loadChannelMessages(selectedChannel);
      } else {
        Alert.alert('❌ Fehler', 'Nachricht konnte nicht gesendet werden');
      }
    } catch (error) {
      console.error('❌ Chat senden Fehler:', error);
      Alert.alert('❌ Fehler', 'Nachricht konnte nicht gesendet werden');
    } finally {
      setSendingMessage(false);
    }
  };

  const startChatRealtime = () => {
    console.log('🚀 Starte Echtzeit-Chat für Channel:', selectedChannel);
    
    // Stoppe vorheriges Interval
    if (chatInterval) {
      clearInterval(chatInterval);
    }
    
    // Lade zuerst aktuelle Nachrichten
    if (selectedChannel) {
      loadChannelMessages(selectedChannel);
    }
    
    // Starte Echtzeit-Updates alle 3 Sekunden (optimiert für Performance)
    const interval = setInterval(() => {
      if (showModernChatModal && selectedChannel) {
        console.log('🔄 Aktualisiere Chat-Nachrichten...');
        loadChannelMessages(selectedChannel);
      } else {
        console.log('⏹️ Chat-Modal geschlossen, stoppe Updates');
        clearInterval(interval);
      }
    }, 3000);
    
    setChatInterval(interval);
  };

  const stopChatRealtime = () => {
    if (chatInterval) {
      clearInterval(chatInterval);
      setChatInterval(null);
    }
  };

  // Lade verfügbare Team-Mitglieder für private Channels
  const loadAvailableMembers = async () => {
    try {
      const response = await fetch(`${API_URL}/api/users`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const members = await response.json();
        // Entferne den aktuellen Benutzer aus der Liste
        const filteredMembers = members.filter(member => member.id !== user.id);
        setAvailableMembers(filteredMembers);
        console.log(`👥 ${filteredMembers.length} verfügbare Mitglieder geladen`);
      }
    } catch (error) {
      console.error('❌ Fehler beim Laden der Mitglieder:', error);
    }
  };

  // Toggle Mitglieder-Auswahl
  const toggleMemberSelection = (member) => {
    setSelectedMembers(prev => {
      const isSelected = prev.find(m => m.id === member.id);
      if (isSelected) {
        return prev.filter(m => m.id !== member.id);
      } else {
        return [...prev, member];
      }
    });
  };

  // Voice Message Functions
  const requestAudioPermission = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      setAudioPermission(permission.status === 'granted');
      return permission.status === 'granted';
    } catch (error) {
      console.error('❌ Audio permission error:', error);
      return false;
    }
  };

  const startRecording = async () => {
    try {
      const hasPermission = await requestAudioPermission();
      if (!hasPermission) {
        Alert.alert('❌ Berechtigung erforderlich', 'Mikrofon-Berechtigung ist erforderlich für Sprachnachrichten');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY);
      await recording.startAsync();

      setAudioRecording(recording);
      setIsRecording(true);
      setRecordingDuration(0);
      
      // Timer für Aufnahmedauer
      const timer = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

      console.log('🎙️ Audio-Aufnahme gestartet');
      
      // Timer nach 60 Sekunden stoppen
      setTimeout(() => {
        if (isRecording) {
          stopRecording();
        }
        clearInterval(timer);
      }, 60000);

    } catch (error) {
      console.error('❌ Recording start error:', error);
      Alert.alert('❌ Fehler', 'Aufnahme konnte nicht gestartet werden');
    }
  };

  const stopRecording = async () => {
    try {
      if (!audioRecording) return;

      setIsRecording(false);
      await audioRecording.stopAndUnloadAsync();
      
      const uri = audioRecording.getURI();
      setAudioRecording(null);

      console.log('🎙️ Aufnahme gestoppt:', uri);
      return uri;
    } catch (error) {
      console.error('❌ Recording stop error:', error);
      return null;
    }
  };

  const sendVoiceMessage = async () => {
    try {
      const audioUri = await stopRecording();
      if (!audioUri) return;

      // Audio-Datei zu base64 konvertieren
      const audioBase64 = await FileSystem.readAsStringAsync(audioUri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const response = await fetch(`${API_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          content: `🎙️ Sprachnachricht (${recordingDuration}s)`,
          channel: selectedChannel,
          sender_id: user.id,
          sender_name: user.username,
          timestamp: new Date().toISOString(),
          message_type: 'voice',
          audio_data: audioBase64,
          duration: recordingDuration
        })
      });

      if (response.ok) {
        console.log('✅ Sprachnachricht gesendet');
        await loadChannelMessages(selectedChannel);
        setRecordingDuration(0);
      } else {
        Alert.alert('❌ Fehler', 'Sprachnachricht konnte nicht gesendet werden');
      }
    } catch (error) {
      console.error('❌ Voice message send error:', error);
      Alert.alert('❌ Fehler', 'Sprachnachricht konnte nicht gesendet werden');
    }
  };

  const playVoiceMessage = async (audioData, messageId) => {
    try {
      if (playingAudioId === messageId) {
        // Stop current playback
        setPlayingAudioId(null);
        return;
      }

      setPlayingAudioId(messageId);

      // Erstelle temporäre Datei
      const audioUri = FileSystem.documentDirectory + `temp_audio_${messageId}.mp3`;
      await FileSystem.writeAsStringAsync(audioUri, audioData, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const { sound } = await Audio.Sound.createAsync({ uri: audioUri });
      
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          setPlayingAudioId(null);
          sound.unloadAsync();
        }
      });

      await sound.playAsync();
      
    } catch (error) {
      console.error('❌ Voice playback error:', error);
      setPlayingAudioId(null);
    }
  };

  // Load messages for a specific channel (for chat modal)
  const loadMessages = async (channel) => {
    // This function is now handled by the new loadChannelMessages above
    return loadChannelMessages(channel);
  };

  // Load messages for specific channel (original function)
  const loadChannelMessagesOriginal = async (channelId) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const response = await axios.get(`${API_URL}/api/messages?channel=${channelId}`, config);
      
      setChannelMessages(prev => ({
        ...prev,
        [channelId]: response.data
      }));
      
    } catch (error) {
      console.error('❌ Error loading channel messages:', error);
      setChannelMessages(prev => ({
        ...prev,
        [channelId]: []
      }));
    }
  };

  // Delete chat message
  const deleteChat = async (messageId) => {
    if (!messageId) {
      Alert.alert('❌ Fehler', 'Nachrichten-ID ist ungültig');
      return;
    }

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log('🗑️ Lösche Nachricht:', messageId);
      const response = await axios.delete(`${API_URL}/api/messages/${messageId}`, config);
      console.log('✅ Nachricht gelöscht:', response.status);
      
      Alert.alert('✅ Chat gelöscht', 'Nachricht wurde erfolgreich gelöscht!');
      await loadRecentMessages(); // Reload messages
      await loadAllMessages(); // Reload all messages too
      
    } catch (error) {
      console.error('❌ Delete message error:', error);
      console.error('❌ Error details:', error.response?.data);
      
      const errorMsg = error.response?.data?.detail || 
                      error.response?.data?.message || 
                      'Nachricht konnte nicht gelöscht werden';
      
      Alert.alert('❌ Fehler', errorMsg);
    }
  };

  // Open chat for reply
  const openChatReply = (message) => {
    setSelectedChat(message);
    setChatReply('');
    setShowChatModal(true);
  };

  // Notification Functions
  const createNotification = async (recipientId, title, content, type) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const notificationData = {
        recipient_id: recipientId,
        title: title,
        content: content,
        type: type,
        sender_id: user.id,
        sender_name: user.username
      };

      await axios.post(`${API_URL}/api/notifications`, notificationData, config);
      console.log('🔔 Benachrichtigung erstellt:', title);

    } catch (error) {
      console.error('❌ Notification error:', error);
    }
  };

  const loadNotifications = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const response = await axios.get(`${API_URL}/api/notifications`, config);
      setNotifications(response.data);
      
      const unread = response.data.filter(n => !n.is_read).length;
      setUnreadNotifications(unread);

    } catch (error) {
      console.error('❌ Error loading notifications:', error);
    }
  };

  const markNotificationAsRead = async (notificationId) => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      await axios.put(`${API_URL}/api/notifications/${notificationId}/read`, {}, config);
      await loadNotifications(); // Reload notifications

    } catch (error) {
      console.error('❌ Error marking notification as read:', error);
    }
  };

  // Geocode address to coordinates
  const geocodeAddress = async (address) => {
    if (!address || address.trim().length < 3) return null;
    
    try {
      console.log('🗺️ Geocoding Adresse:', address);
      
      // Use OpenStreetMap Nominatim for geocoding (free)
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1&countrycodes=de`
      );
      
      if (response.ok) {
        const data = await response.json();
        if (data && data.length > 0) {
          const location = {
            lat: parseFloat(data[0].lat),
            lng: parseFloat(data[0].lon),
            display_name: data[0].display_name
          };
          console.log('✅ Geocoding erfolgreich:', location);
          return location;
        }
      }
      
      console.log('⚠️ Keine Koordinaten für Adresse gefunden');
      return null;
      
    } catch (error) {
      console.error('❌ Geocoding Fehler:', error);
      return null;
    }
  };

  // Chat Management Functions
  const createPrivateChat = (chatName = 'Neuer Chat') => {
    const newChat = {
      id: Date.now().toString(),
      name: chatName,
      created_at: new Date().toISOString(),
      messages: [],
      unread_count: 0
    };
    
    setPrivateChats(prev => [...prev, newChat]);
    setSelectedChat(newChat);
    return newChat;
  };

  const deletePrivateChat = (chatId) => {
    setPrivateChats(prev => prev.filter(chat => chat.id !== chatId));
    if (selectedChat?.id === chatId) {
      setSelectedChat(null);
    }
    setShowChatOptions(null);
  };

  const updateChatName = (chatId, newName) => {
    setPrivateChats(prev => prev.map(chat => 
      chat.id === chatId ? { ...chat, name: newName.trim() || 'Unbenannter Chat' } : chat
    ));
    setEditingChatName(null);
    setNewChatName('');
  };

  const addMessageToChat = (chatId, message) => {
    setPrivateChats(prev => prev.map(chat => 
      chat.id === chatId 
        ? { 
            ...chat, 
            messages: [...chat.messages, message],
            last_message: message.content,
            last_message_time: message.timestamp
          } 
        : chat
    ));
  };

  // Send Message Function (verbessert für Chat-System)
  const sendMessage = async (type = 'private') => {
    if (!newMessage.trim()) return;

    // Erstelle Chat falls noch nicht vorhanden
    let currentChat = selectedChat;
    if (!currentChat && type === 'private') {
      currentChat = createPrivateChat('Privater Chat');
    }

    try {
      const messageData = {
        content: newMessage.trim(),
        sender: user?.username || 'Unbekannt',
        type: type,
        channel: type === 'private' ? 'private' : 'general',
        timestamp: new Date().toISOString(),
        user_id: user?.id,
        chat_id: currentChat?.id
      };

      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      // Sende an Backend
      const response = await axios.post(`${API_URL}/api/messages`, messageData, config);
      
      // Füge zu lokalem Chat hinzu
      if (currentChat) {
        addMessageToChat(currentChat.id, {
          ...messageData,
          id: response.data.id || Date.now(),
          created_at: new Date().toISOString()
        });
      }
      
      // Reset input
      setNewMessage('');
      
      console.log('✅ Message sent successfully to chat:', currentChat?.name);
      
    } catch (error) {
      console.error('❌ Error sending message:', error);
      Alert.alert(`❌ Nachricht konnte nicht gesendet werden`);
    }
  };

  const openIncidentDetails = (incident) => {
    setSelectedIncident(incident);
    setShowIncidentModal(true);
  };

  const openIncidentMap = (incident) => {
    setSelectedIncident(incident);
    setShowMapModal(true);
  };

  const takeIncident = async () => {
    if (!selectedIncident) return;
    
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};
      
      const response = await axios.put(`${API_URL}/api/incidents/${selectedIncident.id}/assign`, {}, config);
      
      const updatedIncident = response.data;
      setSelectedIncident(updatedIncident);
      
      Alert.alert('✅ Erfolg', 'Vorfall wurde Ihnen zugewiesen!');
      await loadData();
    } catch (error) {
      Alert.alert('❌ Fehler', 'Vorfall konnte nicht zugewiesen werden');
    }
  };

  const completeSelectedIncident = async () => {
    if (!selectedIncident) return;
    
    Alert.alert(
      '✅ Vorfall abschließen',
      'Möchten Sie diesen Vorfall als erledigt markieren?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Erledigt',
          onPress: async () => {
            try {
              const config = token ? {
                headers: { Authorization: `Bearer ${token}` }
              } : {};
              
              await axios.put(`${API_URL}/api/incidents/${selectedIncident.id}/complete`, {}, config);
              
              Alert.alert('✅ Erfolg', 'Vorfall wurde als erledigt markiert!');
              setShowIncidentModal(false);
              setSelectedIncident(null);
              await loadData();
            } catch (error) {
              Alert.alert('❌ Fehler', 'Vorfall konnte nicht abgeschlossen werden');
            }
          }
        }
      ]
    );
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#EF4444';
      case 'medium': return '#F59E0B';
      case 'low': return '#10B981';
      default: return colors.textMuted;
    }
  };

  // Helper function für Status-Farben
  const getStatusColor = (status) => {
    switch (status) {
      case 'Im Dienst': return colors.success;
      case 'approved': return colors.success;
      case 'rejected': return colors.error;
      case 'pending': return colors.warning;
      case 'Pause': return colors.warning;
      case 'Einsatz': return colors.error;
      case 'Streife': return colors.primary;
      case 'Nicht verfügbar': return colors.textMuted;
      case 'ok': return colors.success;
      case 'help_needed': return colors.warning;
      case 'emergency': return colors.error;
      default: return colors.textMuted;
    }
  };

  // Safe Modal Transition Helper - prevents multiple modals opening
  const safeModalTransition = (closeCurrentModal, openNewModal, loadDataFn = null) => {
    if (modalTransitionLock) return; // Prevent multiple rapid clicks
    
    // Clear any pending timeouts
    pendingTimeouts.forEach(timeout => clearTimeout(timeout));
    setPendingTimeouts([]);
    
    setModalTransitionLock(true);
    closeCurrentModal();
    
    const timeout = setTimeout(() => {
      try {
        if (loadDataFn) loadDataFn();
        openNewModal();
      } catch (error) {
        console.error('❌ Modal transition error:', error);
      } finally {
        // Ensure modalTransitionLock is always reset
        try {
          setModalTransitionLock(false);
        } catch (lockError) {
          console.error('❌ Modal lock reset error:', lockError);
        }
      }
    }, 150);
    
    setPendingTimeouts([timeout]);
  };

  // REPARIERTE GPS-Funktion mit Web + Mobile Support
  const getCurrentLocation = async () => {
    console.log('📍 GPS Button geklickt - starte Standortermittlung...');
    
    try {
      // 🔧 FIX: Web-Browser GPS als Fallback
      if (Platform.OS === 'web') {
        console.log('🌐 Web-Browser erkannt - verwende HTML5 Geolocation');
        
        return new Promise((resolve, reject) => {
          if (!navigator.geolocation) {
            Alert.alert(
              '❌ GPS nicht verfügbar',
              'Ihr Browser unterstützt keine GPS-Lokalisierung. Bitte Adresse manuell eingeben.'
            );
            reject(new Error('Geolocation not supported'));
            return;
          }
          
          navigator.geolocation.getCurrentPosition(
            (position) => {
              const locationData = {
                lat: position.coords.latitude,
                lng: position.coords.longitude,
                accuracy: position.coords.accuracy
              };
              console.log('✅ Web-GPS erfolgreich:', locationData);
              resolve(locationData);
            },
            (error) => {
              console.error('❌ Web-GPS Fehler:', error);
              Alert.alert(
                '❌ GPS-Fehler',
                'GPS-Standort im Browser konnte nicht ermittelt werden. Bitte aktivieren Sie die Standort-Berechtigung.'
              );
              reject(error);
            },
            {
              enableHighAccuracy: true,
              timeout: 15000,
              maximumAge: 60000
            }
          );
        });
      }
      
      // 📱 Mobile GPS mit expo-location
      console.log('📱 Mobile Gerät erkannt - verwende expo-location');
      
      // Request location permission
      const permissionResult = await Location.requestForegroundPermissionsAsync();
      
      if (permissionResult.status !== 'granted') {
        console.log('❌ Standort-Berechtigung verweigert');
        Alert.alert(
          '📍 Berechtigung erforderlich', 
          'Bitte erlauben Sie der App den Zugriff auf Ihren Standort, um die GPS-Funktion zu nutzen.'
        );
        return null;
      }

      console.log('✅ Mobile GPS-Berechtigung erteilt, ermittle Position...');
      
      // Get current position
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        timeout: 15000,
      });

      console.log('✅ Mobile GPS erfolgreich ermittelt:', location);
      
      return {
        lat: location.coords.latitude,
        lng: location.coords.longitude,
        accuracy: location.coords.accuracy
      };
      
    } catch (error) {
      console.error('❌ GPS-Fehler (alle Versuche):', error);
      
      Alert.alert(
        '❌ GPS-Fehler',
        'Standort konnte nicht ermittelt werden. Mögliche Ursachen:\n\n• GPS ist deaktiviert\n• Berechtigung verweigert\n• Kein GPS-Signal\n\nBitte Adresse manuell eingeben.'
      );
      
      return null;
    }
  };

  // Use current location for incident form
  const useCurrentLocationForIncident = async () => {
    console.log('📍 GPS-Button wurde geklickt - starte Standortabfrage...');
    
    // Zeige Loading-Feedback
    Alert.alert('📍 GPS', 'Ermittele aktuelle Position...');
    
    try {
      const location = await getCurrentLocation();
      if (location) {
        const locationString = `📍 ECHTE GPS-Daten: ${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}`;
        
        // ✅ KRITISCH: Setze echte GPS-Koordinaten
        setIncidentFormData(prev => ({
          ...prev,
          location: locationString,
          // ✅ ECHTE GPS-Koordinaten für Submit
          coordinates: {
            lat: location.lat,
            lng: location.lng,
            accuracy: location.accuracy,
            isRealGPS: true
          }
        }));
        
        console.log('✅ ECHTE GPS-Daten für Vorfall gesetzt:', locationString);
        console.log('🗺️ Echte Koordinaten für Karte gespeichert:', location);
        
        Alert.alert(
          '✅ Echte GPS-Daten erfasst!', 
          `Ihre aktuelle Position wurde präzise ermittelt:\n\n📍 Lat: ${location.lat.toFixed(6)}\n📍 Lng: ${location.lng.toFixed(6)}\n🎯 Genauigkeit: ${location.accuracy?.toFixed(0)}m\n\n✅ Diese echten Koordinaten werden gesendet!`
        );
      } else {
        // Kein GPS verfügbar
        Alert.alert(
          '⚠️ GPS nicht verfügbar',
          'Echte GPS-Koordinaten konnten nicht ermittelt werden.\n\n❗ Es werden Standard-Koordinaten für Schwelm verwendet.\n\nFür genaue Ortung bitte GPS aktivieren und erneut versuchen.'
        );
      }
    } catch (error) {
      console.error('❌ Fehler bei GPS-Standortermittlung:', error);
      Alert.alert(
        '❌ GPS-Fehler',
        'GPS-Standort konnte nicht ermittelt werden.\n\n❗ Es werden Standard-Koordinaten verwendet.\n\nBitte GPS aktivieren oder Adresse manuell eingeben.'
      );
    }
  };

  // Dynamic Styles basierend auf Theme
  const dynamicStyles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      flex: 1,
    },
    
    // Modern Header
    homeHeader: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 24,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    headerContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    headerLeft: {
      flex: 1,
    },
    welcomeText: {
      fontSize: 16,
      color: 'rgba(255, 255, 255, 0.8)',
      marginBottom: 4,
    },
    userName: {
      fontSize: isVerySmallScreen ? 20 : isSmallScreen ? 24 : 28,
      fontWeight: 'bold',
      color: '#FFFFFF',
      marginBottom: 8,
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      alignSelf: 'flex-start',
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: 8,
    },
    userRole: {
      fontSize: 14,
      color: '#FFFFFF',
      fontWeight: '600',
    },
    
    // Modern Top Header Styles
    modernTopHeader: {
      backgroundColor: colors.primary,
      paddingHorizontal: isVerySmallScreen ? 12 : isSmallScreen ? 16 : 20,
      paddingTop: isVerySmallScreen ? 8 : isSmallScreen ? 10 : 12,
      paddingBottom: isVerySmallScreen ? 10 : isSmallScreen ? 13 : 16,
      borderBottomLeftRadius: isVerySmallScreen ? 16 : 20,
      borderBottomRightRadius: isVerySmallScreen ? 16 : 20,
      elevation: 8,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
    },
    modernHeaderContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modernUserSection: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    modernUserAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
      borderWidth: 2,
      borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    modernUserInfo: {
      flex: 1,
    },
    modernUserName: {
      fontSize: 18,
      fontWeight: '700',
      color: '#FFFFFF',
      marginBottom: 2,
    },
    modernUserRole: {
      fontSize: 13,
      color: 'rgba(255, 255, 255, 0.85)',
      fontWeight: '500',
    },
    modernHeaderActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    modernHeaderButton: {
      width: isVerySmallScreen ? 32 : isSmallScreen ? 36 : 40,
      height: isVerySmallScreen ? 32 : isSmallScreen ? 36 : 40,
      borderRadius: isVerySmallScreen ? 16 : isSmallScreen ? 18 : 20,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    
    // User Selection Styles
    userSelectionContainer: {
      maxHeight: 400,
      backgroundColor: colors.card,
      borderRadius: 12,
      marginTop: 8,
    },
    userSelectionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    userSelectionName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    userSelectionDetails: {
      fontSize: 12,
      color: colors.textMuted,
    },
    userSelectionContainer: {
      marginTop: 8,
    },
    userSelectionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 16,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    userSelectionItemSelected: {
      backgroundColor: colors.primary + '20',
      borderColor: colors.primary,
      borderWidth: 1,
    },
    userSelectionAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    
    // Modern Top Header Styles
    modernTopHeader: {
      backgroundColor: colors.primary,
      paddingHorizontal: isVerySmallScreen ? 12 : isSmallScreen ? 16 : 20,
      paddingTop: isVerySmallScreen ? 8 : isSmallScreen ? 10 : 12,
      paddingBottom: isVerySmallScreen ? 10 : isSmallScreen ? 13 : 16,
      borderBottomLeftRadius: isVerySmallScreen ? 16 : 20,
      borderBottomRightRadius: isVerySmallScreen ? 16 : 20,
      elevation: 8,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
    },
    modernHeaderContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modernUserSection: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    modernUserAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
      borderWidth: 2,
      borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    modernUserInfo: {
      flex: 1,
    },
    modernUserName: {
      fontSize: 18,
      fontWeight: '700',
      color: '#FFFFFF',
      marginBottom: 2,
    },
    modernUserRole: {
      fontSize: 13,
      color: 'rgba(255, 255, 255, 0.85)',
      fontWeight: '500',
    },
    modernHeaderActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    modernHeaderButton: {
      width: isVerySmallScreen ? 32 : isSmallScreen ? 36 : 40,
      height: isVerySmallScreen ? 32 : isSmallScreen ? 36 : 40,
      borderRadius: isVerySmallScreen ? 16 : isSmallScreen ? 18 : 20,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    userSelectionAvatarImage: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    userSelectionInfo: {
      flex: 1,
    },
    userSelectionName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    userSelectionBadge: {
      fontSize: 12,
      color: colors.textMuted,
    },
    userSelectionCheckbox: {
      marginLeft: 8,
    },
    selectedMembersContainer: {
      marginTop: 16,
      padding: 16,
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    selectedMembersTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    selectedMembersList: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    selectedMemberChip: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    selectedMemberChipText: {
      fontSize: 12,
      color: '#FFFFFF',
      fontWeight: '500',
    },
    statusHeaderText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
      paddingHorizontal: 16,
      paddingVertical: 8,
      backgroundColor: colors.background,
    },
    recipientHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    headerButtons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    sosHeaderButton: {
      backgroundColor: '#FF0000',
      flexDirection: 'row',
      paddingHorizontal: 8,
      width: 60,
      height: 36,
      borderRadius: 18,
      gap: 4,
      shadowColor: '#FF0000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.5,
      shadowRadius: 4,
      elevation: 6,
    },
    sosButtonText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: 'bold',
    },

    // SOS Modal Styles
    sosAlarmCard: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 20,
      marginBottom: 16,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border + '30',
    },
    sosAlarmIcon: {
      marginRight: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    sosAlarmContent: {
      flex: 1,
    },
    sosAlarmTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    sosAlarmDescription: {
      fontSize: 14,
      color: colors.textMuted,
      lineHeight: 20,
    },

    // Shift Management Component Modal Styles (exact copy)
    shiftModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    shiftModalContainer: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 24,
      width: '90%',
      maxWidth: 400,
    },
    shiftModernModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border + '30',
      marginBottom: 20,
    },
    shiftModernModalIconContainer: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primary + '20',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    shiftModernModalTitleContainer: {
      flex: 1,
    },
    shiftModernModalTitle: {
      fontSize: isVerySmallScreen ? 16 : isSmallScreen ? 18 : 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    shiftModernModalSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    shiftModernModalCloseButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.textMuted + '15',
      justifyContent: 'center',
      alignItems: 'center',
    },
    shiftModernModalContent: {
      flex: 1,
      paddingBottom: 20,
    },
    shiftModernFormSection: {
      marginBottom: 24,
    },
    shiftModernSectionLabel: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
    },
    shiftModernInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
      marginBottom: 16,
    },
    shiftModernInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      padding: 0,
    },
    shiftModernInputLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    shiftInputHint: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 8,
      fontStyle: 'italic',
    },
    shiftModernModalActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingTop: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border + '30',
    },
    shiftModernActionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
      marginHorizontal: 6,
    },
    shiftModernActionButtonText: {
      fontSize: 16,
      fontWeight: '700',
    },

    // Statistics Grid
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 12,
    },
    statCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      flex: 1,
      minWidth: 100,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statNumber: {
      fontSize: isVerySmallScreen ? 18 : isSmallScreen ? 20 : 24,
      fontWeight: '700',
      color: colors.text,
      marginTop: 8,
    },
    statLabel: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      textAlign: 'center',
    },

    // User Cards
    userCard: {
      backgroundColor: colors.background,
      borderRadius: 16,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    userCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    userAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.primary + '20',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    userInfo: {
      flex: 1,
    },
    userName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    userEmail: {
      fontSize: 14,
      color: colors.textMuted,
      marginTop: 2,
    },
    statusBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
    },
    statusBadgeText: {
      fontSize: 12,
      fontWeight: '600',
    },
    userCardDetails: {
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border + '30',
    },
    userDetailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    userDetailText: {
      fontSize: 14,
      color: colors.textMuted,
      marginLeft: 8,
    },
    adminActions: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 12,
    },
    actionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 16,
      gap: 8,
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
    },
    actionButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 0.5,
    },

    // Status Grid
    statusGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    statusCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      flex: 1,
      minWidth: 140,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statusIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 8,
    },
    statusTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    statusCount: {
      fontSize: 12,
      color: colors.textMuted,
    },

    // Attendance Cards
    attendanceCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    attendanceInfo: {
      flex: 1,
      marginLeft: 12,
    },
    attendanceName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    attendanceDetails: {
      gap: 4,
    },
    attendanceDetail: {
      fontSize: 12,
      color: colors.textMuted,
    },

    // Vacation Request Cards
    vacationRequestCard: {
      backgroundColor: colors.background,
      borderRadius: 16,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    requestHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    requestUserInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    requestUserName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    requestDate: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    requestDetails: {
      marginBottom: 12,
      gap: 8,
    },
    detailRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    detailText: {
      fontSize: 14,
      color: colors.text,
      marginLeft: 8,
      flex: 1,
    },
    requestActions: {
      flexDirection: 'row',
      gap: 12,
    },

    // Empty State
    emptyState: {
      alignItems: 'center',
      paddingVertical: 32,
    },
    emptyStateText: {
      fontSize: 16,
      color: colors.textMuted,
      marginTop: 16,
      textAlign: 'center',
    },

    // Rejection Modal Styles
    rejectionWarning: {
      backgroundColor: colors.error + '10',
      borderColor: colors.error + '30',
      borderWidth: 1,
      borderRadius: 16,
      padding: 20,
      alignItems: 'center',
      marginBottom: 24,
    },
    rejectionWarningIcon: {
      marginBottom: 12,
    },
    rejectionWarningTitle: {
      fontSize: 18,
      fontWeight: '700',  
      color: colors.error,
      marginBottom: 8,
      textAlign: 'center',
    },
    rejectionWarningText: {
      fontSize: 14,
      color: colors.text,
      textAlign: 'center',
      lineHeight: 20,
    },
    rejectionHint: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 8,
      fontStyle: 'italic',
    },
    rejectionButtonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 20,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rejectionCancelButton: {
      backgroundColor: colors.textMuted + '20',
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      flex: 1,
      marginRight: 8,
      alignItems: 'center',
    },
    rejectionCancelButtonText: {
      color: colors.textMuted,
      fontSize: 16,
      fontWeight: '600',
    },
    rejectionSubmitButton: {
      backgroundColor: colors.error,
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      flex: 1,
      marginLeft: 8,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
    },
    rejectionSubmitButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      marginLeft: 8,
    },
    
    // Legacy SOS Styles (kept for compatibility)
    sosIconContainer: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: 'rgba(255, 0, 0, 0.1)',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    sosModalTitle: {
      fontSize: 24,
      fontWeight: 'bold',
      color: '#FF0000',
      marginBottom: 8,
    },
    sosModalSubtitle: {
      fontSize: 16,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    sosWarningBox: {
      backgroundColor: '#FFF3CD',
      borderColor: '#F59E0B',
      borderWidth: 2,
      borderRadius: 12,
      padding: 20,
      marginBottom: 24,
    },
    sosWarningTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: '#D97706',
      marginBottom: 12,
    },
    sosWarningText: {
      fontSize: 16,
      color: '#92400E',
      lineHeight: 24,
    },
    sosLocationInfo: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
      marginBottom: 32,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sosLocationTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 8,
    },
    sosLocationText: {
      fontSize: 16,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    sosSendButton: {
      backgroundColor: '#DC2626',
      borderRadius: 16,
      padding: 24,
      alignItems: 'center',
      shadowColor: '#DC2626',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    sosSendButtonText: {
      color: '#FFFFFF',
      fontSize: 20,
      fontWeight: 'bold',
      marginTop: 12,
      marginBottom: 8,
    },
    sosSendButtonSubtext: {
      color: 'rgba(255, 255, 255, 0.9)',
      fontSize: 14,
      textAlign: 'center',
    },
    teamGroup: {
      marginBottom: 20,
      backgroundColor: colors.card,
      borderRadius: 12,
      overflow: 'hidden',
    },
    teamGroupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      backgroundColor: colors.primary,
      gap: 8,
    },
    teamGroupTitle: {
      flex: 1,
      fontSize: 18,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    teamMemberCount: {
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    teamMemberCountText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: 'bold',
    },
    teamMemberCard: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    memberInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    memberPhotoContainer: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    memberPhoto: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    memberPhotoPlaceholder: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    memberDetails: {
      flex: 1,
    },
    memberName: {
      fontSize: 16,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 2,
    },
    memberRank: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    statusIndicator: {
      alignItems: 'center',
      gap: 4,
    },
    statusText: {
      fontSize: 12,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    // Mobile-Responsive Filter Tabs
    filterScrollContainer: {
      marginBottom: 16,
    },
    filterScrollContent: {
      paddingHorizontal: 4,
    },
    mobileFilterTab: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginHorizontal: 4,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      minWidth: 80,
    },
    mobileFilterTabActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    mobileFilterTabText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 2,
    },
    mobileFilterTabTextActive: {
      color: '#FFFFFF',
    },
    mobileFilterTabCount: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.primary,
      textAlign: 'center',
    },
    mobileFilterTabCountActive: {
      color: '#FFFFFF',
    },

    // Modern Stats
    statsContainer: {
      flexDirection: 'row',
      paddingHorizontal: 20,
      paddingTop: 24,
      gap: 16,
    },
    statCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderLeftWidth: 4,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    statContent: {
      padding: 16,
    },
    statHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    statIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    statTrend: {
      opacity: 0.6,
    },
    statNumber: {
      fontSize: 32,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 4,
    },
    statLabel: {
      fontSize: 14,
      color: colors.text,
      fontWeight: '600',
      marginBottom: 4,
    },
    statSubtext: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },

    // Modern Cards
    card: {
      backgroundColor: colors.surface,
      marginHorizontal: 20,
      marginTop: 24,
      borderRadius: 20,
      padding: 20,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 6,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
    },
    cardTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginLeft: 12,
      flex: 1,
    },

    // Modern Incident Cards
    incidentCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      backgroundColor: colors.card,
      borderRadius: 16,
      marginBottom: 12,
      borderLeftWidth: 4,
      borderLeftColor: colors.primary,
    },
    incidentIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    incidentContent: {
      flex: 1,
    },
    incidentTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    incidentTime: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 4,
    },
    incidentStatus: {
      fontSize: 13,
      fontWeight: '600',
      textTransform: 'uppercase',
    },
    incidentActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    mapButton: {
      backgroundColor: colors.primary,
      borderRadius: 16,
      width: 32,
      height: 32,
      justifyContent: 'center',
      alignItems: 'center',
    },
    deleteButton: {
      backgroundColor: colors.success,
      borderRadius: 16,
      width: 32,
      height: 32,
      justifyContent: 'center',
      alignItems: 'center',
    },
    reportActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    editButton: {
      backgroundColor: colors.primary,
      borderRadius: 16,
      width: 32,
      height: 32,
      justifyContent: 'center',
      alignItems: 'center',
    },
    deleteReportButton: {
      backgroundColor: colors.error,
      borderRadius: 16,
      width: 32,
      height: 32,
      justifyContent: 'center',
      alignItems: 'center',
    },
    deletePersonButton: {
      backgroundColor: colors.error,
      borderRadius: 16,
      width: 32,
      height: 32,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 8,
    },

    // Person Card Styles
    personCard: {
      backgroundColor: colors.cardBackground,
      borderRadius: 16,
      padding: 16,
      marginVertical: 6,
      marginHorizontal: 2,
      borderLeftWidth: 4,
      borderLeftColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    personInfo: {
      flex: 1,
      marginRight: 12,
    },
    personName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    personDetails: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 2,
    },
    personStatus: {
      fontSize: 14,
      fontWeight: '600',
      marginBottom: 2,
    },
    personCase: {
      fontSize: 12,
      color: colors.textMuted,
      fontStyle: 'italic',
    },
    personActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },

    // Database Statistics Cards  
    dbStatsContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 20,
      flexWrap: 'wrap',
    },
    dbStatCard: {
      flex: 1,
      backgroundColor: colors.cardBackground,
      borderRadius: 12,
      padding: 12,
      margin: 4,
      alignItems: 'center',
      borderWidth: 2,
      minWidth: 70,
    },
    dbStatNumber: {
      fontSize: 20,
      fontWeight: '900',
      marginBottom: 4,
    },
    dbStatLabel: {
      fontSize: 11,
      color: colors.textMuted,
      textAlign: 'center',
      fontWeight: '600',
    },

    // Category Filter Tabs
    categoryTabs: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16,
      paddingHorizontal: 4,
    },
    categoryTab: {
      flex: 1,
      minWidth: 70,
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    categoryTabActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    categoryTabText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
      textAlign: 'center',
    },
    categoryTabTextActive: {
      color: '#FFFFFF',
    },

    // Mobile-Responsive Filter Tabs
    filterScrollContainer: {
      marginBottom: 16,
    },
    filterScrollContent: {
      paddingHorizontal: 4,
    },
    mobileFilterTab: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginHorizontal: 4,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      minWidth: 80,
    },
    mobileFilterTabActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    mobileFilterTabText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 2,
    },
    mobileFilterTabTextActive: {
      color: '#FFFFFF',
    },
    mobileFilterTabCount: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.primary,
      textAlign: 'center',
    },
    mobileFilterTabCountActive: {
      color: '#FFFFFF',
    },

    // Person Modal Picker Styles
    pickerContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    pickerButton: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: colors.cardBackground,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 8,
    },
    pickerButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    pickerButtonText: {
      fontSize: 14,
      color: colors.text,
      fontWeight: '500',
    },
    pickerButtonTextActive: {
      color: '#FFFFFF',
      fontWeight: '600',
    },

    // Person Detail Modal Styles
    detailCard: {
      backgroundColor: colors.cardBackground,
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    detailSectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 8,
    },
    detailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 8,
      flexWrap: 'wrap',
    },
    detailLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
      minWidth: 100,
      flex: 1,
    },
    detailValue: {
      fontSize: 14,
      color: colors.text,
      flex: 2,
      textAlign: 'right',
    },
    detailDescription: {
      fontSize: 14,
      color: colors.text,
      lineHeight: 20,
      textAlign: 'left',
    },
    statusBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
      alignSelf: 'flex-end',
    },
    statusBadgeText: {
      fontSize: 12,
      fontWeight: '600',
    },
    editHeaderButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },

    // Incident Detail Styles
    incidentDetailCard: {
      backgroundColor: colors.cardBackground,
      borderRadius: 16,
      padding: 16,
      marginVertical: 8,
      marginHorizontal: 2,
      borderLeftWidth: 6,
      flexDirection: 'column',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    incidentDetailTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    incidentDescription: {
      fontSize: 14,
      color: colors.text,
      marginBottom: 8,
      lineHeight: 20,
    },
    incidentLocation: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 4,
    },
    incidentStatusRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
      flexWrap: 'wrap',
    },
    incidentStatusBadge: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 12,
      borderWidth: 1,
      fontSize: 12,
      fontWeight: '600',
    },
    incidentPriorityBadge: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 10,
      fontSize: 11,
      fontWeight: '700',
      textAlign: 'center',
    },
    incidentAssignee: {
      fontSize: 12,
      color: colors.success,
      fontWeight: '600',
      marginTop: 4,
    },

    // Incident Action Button Styles
    incidentActions: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 12,
      gap: 8,
    },
    incidentActionBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 3,
      elevation: 3,
    },

    // Search Styles
    searchContainer: {
      marginBottom: 16,
    },
    searchInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.cardBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    searchIcon: {
      marginRight: 12,
    },
    searchInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      fontWeight: '500',
    },
    clearSearchButton: {
      marginLeft: 8,
      padding: 4,
    },

    // Card Header Right
    cardHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },

    // Status Count Badge
    statusCount: {
      backgroundColor: colors.secondary,
      borderRadius: 12,
      paddingHorizontal: 8,
      paddingVertical: 4,
      minWidth: 24,
      height: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    statusCountText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
      textAlign: 'center',
    },

    // Summary Row for Overview Cards
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    summaryItem: {
      alignItems: 'center',
      flex: 1,
    },
    summaryNumber: {
      fontSize: 18,
      fontWeight: '800',
      marginBottom: 2,
    },
    summaryLabel: {
      fontSize: 10,
      color: colors.textMuted,
      fontWeight: '600',
      textAlign: 'center',
    },
    
    // Action Buttons
    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.secondary,
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 16,
      marginTop: 8,
    },
    actionText: {
      fontSize: 16,
      fontWeight: '700',
      color: '#FFFFFF',
      marginLeft: 12,
    },

    // Empty State
    emptyState: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: 20,
    },
    emptyIcon: {
      marginBottom: 16,
    },
    emptyText: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: 8,
    },
    emptySubtext: {
      fontSize: 15,
      color: colors.textMuted,
      textAlign: 'center',
      opacity: 0.8,
    },

    // Modern Professional Tab Bar
    tabBar: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      paddingVertical: isVerySmallScreen ? 8 : isSmallScreen ? 12 : 16,
      paddingHorizontal: isVerySmallScreen ? 6 : isSmallScreen ? 8 : 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      elevation: 12,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -6 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
      paddingBottom: 24,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    tabItem: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: isVerySmallScreen ? 10 : isSmallScreen ? 14 : 18,
      paddingHorizontal: isVerySmallScreen ? 4 : isSmallScreen ? 6 : 8,
      borderRadius: isVerySmallScreen ? 20 : isSmallScreen ? 24 : 28,
      marginHorizontal: isVerySmallScreen ? 1 : 2,
    },
    tabItemActive: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.4,
      shadowRadius: 12,
      elevation: 8,
    },
    tabLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      marginTop: 8,
      textAlign: 'center',
      letterSpacing: 0.3,
    },
    tabLabelActive: {
      color: '#FFFFFF',
      fontWeight: '800',
    },

    // Screen Headers
    screenHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 20,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    screenTitle: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.text,
      marginLeft: 12,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerActionButton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 4,
      elevation: 4,
    },
    addButton: {
      padding: 12,
      backgroundColor: colors.primary,
      borderRadius: 12,
    },

    // Form Styles
    form: {
      flex: 1,
      padding: 20,
    },
    formGroup: {
      marginBottom: 20,
    },
    formLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    formInput: {
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      backgroundColor: colors.surface,
      color: colors.text,
    },
    textArea: {
      height: 120,
      textAlignVertical: 'top',
    },
    // Photo Upload Styles
    photoUploadContainer: {
      alignItems: 'center',
      padding: 20,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.border,
      borderStyle: 'dashed',
    },
    photoUploadButtons: {
      flexDirection: 'row',
      gap: 16,
    },
    photoButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 8,
      gap: 8,
    },
    photoButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    photoPreview: {
      position: 'relative',
      width: 120,
      height: 120,
      borderRadius: 60,
      overflow: 'hidden',
    },
    photoPreviewImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    photoOverlay: {
      position: 'absolute',
      bottom: 0,
      right: 0,
      backgroundColor: 'rgba(0,0,0,0.7)',
      borderRadius: 15,
      padding: 6,
    },
    photoContainer: {
      alignItems: 'center',
      marginVertical: 8,
    },
    personPhoto: {
      width: 80,
      height: 80,
      borderRadius: 40,
      resizeMode: 'cover',
      borderWidth: 2,
      borderColor: colors.border,
    },
    noPhotoContainer: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    noPhotoText: {
      fontSize: 10,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 4,
    },
    formHint: {
      fontSize: 12,
      color: colors.textMuted,
      marginBottom: 12,
      fontStyle: 'italic',
    },
    incidentPhotoPreview: {
      width: 200,
      height: 120,
      borderRadius: 8,
      resizeMode: 'cover',
    },
    reportPhoto: {
      width: 150,
      height: 90,
      borderRadius: 8,
      resizeMode: 'cover',
      borderWidth: 1,
      borderColor: colors.border,
    },
    // Team Profile Photo Styles
    officerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    profilePhotoContainer: {
      marginRight: 12,
    },
    profilePhoto: {
      width: 40,
      height: 40,
      borderRadius: 20,
      resizeMode: 'cover',
      borderWidth: 2,
      borderColor: colors.primary,
    },
    profilePhotoPlaceholder: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Theme Toggle Button Style
    themeToggleButton: {
      backgroundColor: colors.elevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    // Professional Stats Styles
    statContent: {
      padding: 16,
    },
    statHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    statIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    statTrend: {
      opacity: 0.6,
    },
    statSubtext: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },
    // Profile Photo Preview Style
    profilePhotoPreview: {
      width: 120,
      height: 120,
      borderRadius: 60,
      resizeMode: 'cover',
    },
    // Quick Navigation Links Styles
    quickLinksContainer: {
      gap: 12,
    },
    quickLinkButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    quickLinkText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
    },
    // Admin Screen Styles
    configItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    configLabel: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    configValue: {
      fontSize: 14,
      color: colors.text,
      fontWeight: '600',
      flex: 1,
      textAlign: 'right',
    },
    adminActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 8,
      marginTop: 12,
      gap: 8,
    },
    adminActionButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    // Modern Admin Button Styles
    modernAdminButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 12,
      marginTop: 12,
      shadowColor: 'rgba(0, 0, 0, 0.1)',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 4,
    },
    modernButtonIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    modernButtonContent: {
      flex: 1,
    },
    modernButtonTitle: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      marginBottom: 2,
    },
    modernButtonSubtitle: {
      color: 'rgba(255, 255, 255, 0.8)',
      fontSize: 13,
      fontWeight: '500',
    },
    // Professional Report Card Styles
    professionalCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 20,
      marginHorizontal: 16,
      marginVertical: 8,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    professionalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
    },
    professionalIconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary + '15',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 16,
    },
    professionalTitleContainer: {
      flex: 1,
    },
    professionalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    professionalSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    professionalActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      gap: 12,
    },
    professionalActionText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
      flex: 1,
      textAlign: 'center',
    },
    // Professional Card Styles (similar to Incident form)
    professionalCard: {
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 20,
      marginHorizontal: 16,
      marginVertical: 8,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    professionalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
    },
    professionalIconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary + '15',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 16,
    },
    professionalTitleContainer: {
      flex: 1,
    },
    professionalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    professionalSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    professionalActionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      gap: 12,
    },
    professionalActionText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
      flex: 1,
      textAlign: 'center',
    },
    // Profile Modal Styles
    profileModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.elevated,
    },
    profileCloseButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    profileHeaderContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginHorizontal: 16,
    },
    profileIconContainer: {
      marginRight: 12,
    },
    profileTitleContainer: {
      flex: 1,
    },
    profileModalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    profileModalSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    profileSaveButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      gap: 6,
    },
    profileSaveButtonText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    // Neue Styles für Profil-Einstellungen
    pickerContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    pickerOption: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      flex: 1,
      minWidth: '45%',
    },
    pickerOptionActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    pickerOptionText: {
      textAlign: 'center',
      fontSize: 14,
      color: colors.text,
    },
    pickerOptionTextActive: {
      color: '#FFFFFF',
      fontWeight: '600',
    },
    toggleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    toggleButtonActive: {
      backgroundColor: colors.warning + '20',
      borderColor: colors.warning,
    },
    toggleButtonText: {
      fontSize: 16,
      color: colors.text,
      flex: 1,
    },
    toggleButtonTextActive: {
      color: colors.warning,
      fontWeight: '600',
    },
    // Quick Navigation Links Styles
    quickLinksContainer: {
      gap: 12,
    },
    quickLinkButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    quickLinkText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
    },
    incidentDetailPhoto: {
      width: 200,
      height: 120,
      borderRadius: 8,
      resizeMode: 'cover',
      borderWidth: 1,
      borderColor: colors.border,
    },
    locationInput: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    locationButton: {
      padding: 14,
      backgroundColor: colors.primary,
      borderRadius: 12,
    },
    priorityButtons: {
      flexDirection: 'row',
      gap: 12,
    },
    priorityButton: {
      flex: 1,
      paddingVertical: 16,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    priorityButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    priorityButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    priorityButtonTextActive: {
      color: '#FFFFFF',
    },
    submitButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: 18,
      borderRadius: 16,
      marginTop: 24,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    submitButtonDisabled: {
      backgroundColor: colors.textMuted,
    },
    submitButtonText: {
      color: '#FFFFFF',
      fontSize: 18,
      fontWeight: '700',
      marginLeft: 12,
    },

    // 🎨 NEUE WARME CARD-STYLES
    warmCard: {
      backgroundColor: colors.card,
      borderRadius: 20,
      padding: 20,
      marginVertical: 10,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 20,
      elevation: 8,
      borderLeftWidth: 4,
      borderLeftColor: colors.primary,
      position: 'relative',
      overflow: 'hidden',
    },
    warmCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    warmCardTitle: {
      fontSize: 20,
      fontWeight: '600',
      color: colors.text,
      letterSpacing: -0.3,
      flex: 1,
    },
    warmCardSubtitle: {
      fontSize: 14,
      color: colors.textSecondary,
      marginTop: 4,
      letterSpacing: 0.2,
      fontStyle: 'italic',
    },
    warmCardContent: {
      gap: 12,
    },
    warmCardActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginTop: 20,
      gap: 12,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },

    // Gradient Card für Premium Features
    gradientCard: {
      borderRadius: 24,
      padding: 24,
      marginVertical: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.3,
      shadowRadius: 24,
      elevation: 12,
      position: 'relative',
      overflow: 'hidden',
    },
    gradientCardOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.primary,
      opacity: 0.1,
    },

    // Glass Card für moderne Effekte
    glassCard: {
      backgroundColor: colors.glassBlur,
      borderRadius: 28,
      padding: 24,
      marginVertical: 12,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.15,
      shadowRadius: 25,
      elevation: 10,
    },

    // 🎨 NEUE WARME TYPOGRAFIE
    warmHeading1: {
      fontSize: 36,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: -1.2,
      lineHeight: 42,
      textShadowColor: colors.shadow,
      textShadowOffset: { width: 2, height: 2 },
      textShadowRadius: 4,
    },
    warmHeading2: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: -0.8,
      lineHeight: 34,
    },
    warmHeading3: {
      fontSize: 22,
      fontWeight: '600',
      color: colors.text,
      letterSpacing: -0.4,
      lineHeight: 28,
    },
    warmBodyLarge: {
      fontSize: 18,
      fontWeight: '400',
      color: colors.text,
      letterSpacing: 0.3,
      lineHeight: 28,
    },
    warmBody: {
      fontSize: 16,
      fontWeight: '400',
      color: colors.text,
      letterSpacing: 0.2,
      lineHeight: 24,
    },
    warmBodySmall: {
      fontSize: 14,
      fontWeight: '400',
      color: colors.textSecondary,
      letterSpacing: 0.2,
      lineHeight: 20,
    },
    warmCaption: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.textMuted,
      letterSpacing: 1,
      lineHeight: 16,
      textTransform: 'uppercase',
    },
    warmLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primary,
      letterSpacing: 0.5,
      marginBottom: 8,
    },

    // Spezielle Text-Effekte
    warmTextGradient: {
      fontSize: 24,
      fontWeight: '700',
      letterSpacing: -0.5,
      // Gradient wird per LinearGradient Component implementiert
    },
    warmTextHighlight: {
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      fontSize: 16,
      fontWeight: '600',
      color: colors.primaryDark,
    },

    // Input Styles im warmen Design
    warmInput: {
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      color: colors.text,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 3,
    },
    warmInputFocused: {
      borderColor: colors.primary,
      shadowColor: colors.primary,
      shadowOpacity: 0.2,
    },
    submitNote: {
      fontSize: 15,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 16,
      fontStyle: 'italic',
    },

    // Team Styles
    teamList: {
      flex: 1,
      padding: 16,
    },
    statusGroup: {
      marginBottom: 24,
    },
    statusHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: 18,
      borderRadius: 16,
      marginBottom: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    statusTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginLeft: 12,
      flex: 1,
    },
    statusCount: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    statusCountText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    officerCard: {
      backgroundColor: colors.surface,
      padding: 20,
      borderRadius: 16,
      marginBottom: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    officerInfo: {
      flex: 1,
    },
    officerName: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 6,
    },
    officerDetails: {
      fontSize: 15,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    officerBadge: {
      fontSize: 13,
      color: colors.textMuted,
    },

    // Modals
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
    },
    saveButtonText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.primary,
    },
    modalContent: {
      flex: 1,
      padding: 20,
    },
    sectionTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
      marginTop: 24,
    },
    profileSectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
      marginTop: 24,
    },
    
    // Profile Action Cards (for Admin Dashboard)
    profileActionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 20,
      marginBottom: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border + '30',
    },
    profileActionIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.success + '20',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    profileActionContent: {
      flex: 1,
    },
    profileActionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    profileActionSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      lineHeight: 18,
    },
    statusOption: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      backgroundColor: colors.card,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    statusOptionActive: {
      backgroundColor: colors.primary + '20',
      borderColor: colors.primary,
    },
    statusOptionText: {
      fontSize: 16,
      color: colors.textSecondary,
      marginLeft: 12,
      flex: 1,
      fontWeight: '500',
    },
    statusOptionTextActive: {
      color: colors.primary,
      fontWeight: '700',
    },

    // Theme Toggle
    themeToggleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.card,
      padding: 16,
      borderRadius: 12,
      marginBottom: 20,
    },
    themeToggleText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
    },

    // Incident Details
    incidentDetailHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 24,
    },
    incidentDetailTitle: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
      marginRight: 16,
    },
    priorityBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    priorityBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    detailSection: {
      marginBottom: 20,
    },
    detailLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
    },
    detailText: {
      fontSize: 16,
      color: colors.text,
      lineHeight: 24,
    },
    actionButtons: {
      marginTop: 24,
      gap: 12,
    },
    takeButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: isSmallScreen ? 16 : 14,
      paddingHorizontal: isSmallScreen ? 20 : 16,
      borderRadius: 12,
      marginVertical: 6,
      minHeight: 48,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 3,
    },
    takeButtonText: {
      color: '#FFFFFF',
      fontSize: isSmallScreen ? 15 : 16,
      fontWeight: '700',
      marginLeft: 8,
    },
    completeButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.success,
      paddingVertical: isSmallScreen ? 16 : 14,
      paddingHorizontal: isSmallScreen ? 20 : 16,
      borderRadius: 12,
      marginVertical: 6,
      minHeight: 48,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 3,
    },
    completeButtonText: {
      color: '#FFFFFF',
      fontSize: isSmallScreen ? 15 : 16,
      fontWeight: '700',
      marginLeft: 8,
    },
    incidentMapButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.warning,
      paddingVertical: 16,
      borderRadius: 12,
    },
    incidentMapButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      marginLeft: 8,
    },

    // Report Writing Styles
    reportTextArea: {
      height: 300,
      textAlignVertical: 'top',
      lineHeight: 22,
    },
    reportPreview: {
      marginBottom: 20,
    },
    previewCard: {
      backgroundColor: colors.card,
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    previewMeta: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    previewContent: {
      fontSize: 14,
      color: colors.text,
      lineHeight: 20,
      marginTop: 8,
    },
    saveOptions: {
      flexDirection: 'row',
      gap: 12,
    },
    optionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 12,
    },
    optionText: {
      fontSize: 14,
      fontWeight: '600',
      marginLeft: 8,
    },

    // RegisterModal Styles
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContent: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      width: '100%',
      maxWidth: 400,
      maxHeight: '90%',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.3,
      shadowRadius: 16,
      elevation: 16,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
    },
    closeButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: colors.background,
    },
    formContainer: {
      flex: 1,
      padding: 20,
    },
    errorContainer: {
      backgroundColor: colors.error + '20',
      padding: 12,
      borderRadius: 8,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.error,
    },
    errorText: {
      color: colors.error,
      fontSize: 14,
      fontWeight: '600',
      textAlign: 'center',
    },
    registerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 12,
      marginTop: 24,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    registerButtonDisabled: {
      backgroundColor: colors.textMuted,
    },
    registerButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      marginLeft: 8,
    },

    // Modern Header Styles
    modernHeaderContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: isVerySmallScreen ? 12 : isSmallScreen ? 16 : 20,
      paddingHorizontal: isVerySmallScreen ? 12 : isSmallScreen ? 16 : 20,
      paddingVertical: isVerySmallScreen ? 10 : isSmallScreen ? 13 : 16,
      backgroundColor: colors.surface,
      borderRadius: 16,
      marginHorizontal: 16,
      marginTop: 16,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    
    headerIconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primary + '15',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
      borderWidth: 2,
      borderColor: colors.primary + '20',
    },
    
    headerTextContainer: {
      flex: 1,
    },
    
    modernTitle: {
      fontSize: isVerySmallScreen ? 18 : isSmallScreen ? 22 : 26,
      fontWeight: '800',
      color: colors.text,
      marginBottom: isVerySmallScreen ? 4 : 6,
      letterSpacing: -0.5,
    },
    
    modernSubtitle: {
      fontSize: 15,
      color: colors.textMuted,
      lineHeight: 22,
      fontWeight: '500',
    },

    // Modern Chat Design Styles
    modernChatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },

    backButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.primary + '15',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },

    chatHeaderInfo: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },

    chatHeaderAvatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 2,
    },

    chatHeaderName: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },

    chatHeaderStatus: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },

    optionsButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },

    messagesArea: {
      flex: 1,
      padding: 16,
      backgroundColor: colors.background,
    },

    modernMessageBubble: {
      maxWidth: '80%',
      marginBottom: 12,
      padding: 12,
      borderRadius: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
      elevation: 1,
    },

    myMessageBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
      borderBottomRightRadius: 4,
    },

    otherMessageBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderBottomLeftRadius: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },

    modernMessageText: {
      fontSize: 16,
      lineHeight: 20,
      marginBottom: 4,
    },

    myMessageText: {
      color: '#FFFFFF',
    },

    otherMessageText: {
      color: colors.text,
    },

    messageSenderName: {
      fontSize: 12,
      fontWeight: '600',
      marginBottom: 4,
      color: colors.primary,
    },

    modernMessageTime: {
      fontSize: 11,
      opacity: 0.7,
    },

    myMessageTime: {
      color: '#FFFFFF',
      textAlign: 'right',
    },

    otherMessageTime: {
      color: colors.textMuted,
    },

    modernMessageInput: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      padding: 16,
      paddingBottom: 32,
    },

    inputContainer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      backgroundColor: colors.background,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 8,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 1,
    },

    textInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      maxHeight: 100,
      minHeight: 40,
      paddingVertical: 8,
      paddingRight: 12,
      lineHeight: 20,
    },

    modernSendButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 8,
    },

    sendButtonActive: {
      backgroundColor: colors.primary,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 4,
      elevation: 3,
    },

    sendButtonInactive: {
      backgroundColor: colors.textMuted + '30',
    },

    emptyChat: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 60,
    },

    emptyChatText: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.textMuted,
      marginBottom: 8,
    },

    emptyChatSubtext: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: 40,
    },

    chatDropdown: {
      position: 'absolute',
      top: 80,
      right: 16,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 8,
      zIndex: 1000,
      minWidth: 200,
    },

    dropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border + '50',
    },

    dropdownText: {
      fontSize: 16,
      color: colors.text,
      marginLeft: 12,
      fontWeight: '500',
    },

    editModal: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 2000,
    },

    editModalContent: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 24,
      minWidth: 300,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
      elevation: 12,
    },

    editModalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
      textAlign: 'center',
    },

    editModalInput: {
      borderWidth: 2,
      borderColor: colors.primary,
      borderRadius: 12,
      padding: 16,
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.background,
      marginBottom: 20,
    },

    editModalButtons: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 12,
    },

    modalButton: {
      flex: 1,
      paddingVertical: 14,
      paddingHorizontal: 20,
      borderRadius: 12,
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },

    cancelButton: {
      backgroundColor: colors.textMuted + '20',
      borderWidth: 1,
      borderColor: colors.textMuted + '50',
    },

    saveButton: {
      backgroundColor: colors.primary,
    },

    cancelButtonText: {
      color: colors.textMuted,
      fontSize: 16,
      fontWeight: '600',
    },

    saveButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    fixedChannelsSection: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },

    privateChatSection: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },

    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },

    sectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },

    channelItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },

    fixedChannel: {
      backgroundColor: colors.background,
    },

    emergencyChannel: {
      borderColor: '#F44336',
      backgroundColor: '#F44336' + '10',
    },

    channelIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },

    channelInfo: {
      flex: 1,
    },

    channelName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },

    channelDescription: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 16,
    },

    channelActions: {
      alignItems: 'center',
    },

    newChatButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
    },

    newChatButtonText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
      marginLeft: 4,
    },

    chatListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 8,
      marginBottom: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },

    chatAvatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.primary + '20',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },

    chatInfo: {
      flex: 1,
    },

    chatName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },

    chatLastMessage: {
      fontSize: 12,
      color: colors.textMuted,
      marginBottom: 2,
    },

    chatTime: {
      fontSize: 10,
      color: colors.textMuted,
      marginBottom: 4,
    },

    chatActions: {
      alignItems: 'flex-end',
    },

    unreadBadge: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      minWidth: 16,
      height: 16,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },

    unreadText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '600',
    },

    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 40,
    },

    emptyText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.textMuted,
      marginTop: 12,
      marginBottom: 4,
    },

    emptySubtext: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: 20,
    },

    chatsList: {
      flex: 1,
    },
    chatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    
    chatHeaderTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
      textAlign: 'center',
    },

    chatOptionsModal: {
      position: 'absolute',
      top: 70,
      right: 16,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 5,
      zIndex: 1000,
    },

    chatOption: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: 'transparent',
    },

    chatOptionText: {
      fontSize: 16,
      color: colors.text,
      marginLeft: 12,
    },

    editNameModal: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 2000,
    },

    editNameTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 16,
    },

    editNameInput: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.background,
      minWidth: 250,
      marginBottom: 16,
    },

    editNameButtons: {
      flexDirection: 'row',
      gap: 12,
    },

    editNameButton: {
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 6,
      alignItems: 'center',
    },

    newChatButton: {
      backgroundColor: colors.primary,
      borderRadius: 20,
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },

    chatsList: {
      flex: 1,
    },

    chatListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },

    chatAvatar: {
      width: 50,
      height: 50,
      borderRadius: 25,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },

    chatInfo: {
      flex: 1,
    },

    chatName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },

    chatLastMessage: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 2,
    },

    chatTime: {
      fontSize: 12,
      color: colors.textMuted,
    },

    chatActions: {
      alignItems: 'center',
    },

    unreadBadge: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      minWidth: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },

    unreadText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },

    screenHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    chatContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    chatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 8,
      marginRight: 12,
    },
    chatHeaderInfo: {
      flex: 1,
    },
    chatHeaderName: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.text,
    },
    chatHeaderStatus: {
      fontSize: 14,
      color: colors.success,
      marginTop: 2,
    },
    messagesList: {
      flex: 1,
      padding: 16,
    },
    messageContainer: {
      marginVertical: 4,
    },
    myMessage: {
      alignItems: 'flex-end',
    },
    theirMessage: {
      alignItems: 'flex-start',
    },
    messageBubble: {
      maxWidth: '80%',
      padding: 12,
      borderRadius: 16,
    },
    
    myMessageBubble: {
      backgroundColor: colors.primary,
      borderBottomRightRadius: 4,
    },
    
    theirMessageBubble: {
      backgroundColor: colors.border,
      borderBottomLeftRadius: 4,
    },
    messageText: {
      fontSize: 16,
      lineHeight: 20,
    },
    myMessageText: {
      color: '#FFFFFF',
    },
    theirMessageText: {
      color: colors.text,
    },
    messageTime: {
      fontSize: 12,
      marginTop: 4,
    },
    myMessageTime: {
      color: 'rgba(255, 255, 255, 0.7)',
    },
    theirMessageTime: {
      color: colors.textMuted,
    },
    
    senderName: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      marginBottom: 4,
    },
    messageInputContainer: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
    },
    messageInputRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      padding: 16,
    },
    
    messageInput: {
      flex: 1,
      minHeight: 40,
      maxHeight: 100,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 10,
      marginRight: 8,
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.background,
    },
    sendButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
    },
    sendButtonDisabled: {
      backgroundColor: colors.textMuted,
    },
    chatListContainer: {
      flex: 1,
      paddingHorizontal: 16,
    },
    chatListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    chatAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primary + '20',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    chatInfo: {
      flex: 1,
    },
    chatName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    chatLastMessage: {
      fontSize: 14,
      color: colors.textMuted,
    },
    chatMeta: {
      alignItems: 'flex-end',
    },
    chatTime: {
      fontSize: 12,
      color: colors.textMuted,
      marginBottom: 4,
    },
    unreadBadge: {
      backgroundColor: colors.error,
      borderRadius: 10,
      paddingHorizontal: 6,
      paddingVertical: 2,
      minWidth: 20,
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    unreadCount: {
      fontSize: 12,
      fontWeight: '600',
      color: '#FFFFFF',
    },

    // Channel Tabs
    channelTabs: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    
    channelTab: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      marginHorizontal: 4,
      backgroundColor: colors.background,
    },
    
    activeChannelTab: {
      backgroundColor: colors.primary + '20',
    },
    
    channelTabText: {
      fontSize: 14,
      color: colors.textMuted,
      marginLeft: 6,
    },
    
    activeChannelTabText: {
      color: colors.primary,
      fontWeight: '600',
    },

    chatContent: {
      flex: 1,
    },

    channelContainer: {
      flex: 1,
    },

    channelMessages: {
      flex: 1,
      padding: 16,
    },
    header: {
      paddingHorizontal: 20,
      paddingVertical: 16,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textMuted,
    },
    emptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 60,
    },
    emptyIcon: {
      marginBottom: 16,
    },
    emptyText: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    emptySubtext: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },

    // Missing styles for inline report form
    locationInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    gpsButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      gap: 4,
    },
    gpsButtonText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },
    priorityContainer: {
      flexDirection: 'row',
      gap: 8,
    },

    // Map styles for incident details
    mapThumbnail: {
      borderRadius: 12,
      overflow: 'hidden',
      elevation: 4,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
    },
    mapPreview: {
      backgroundColor: colors.surface,
      padding: 20,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 200,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.border,
      borderStyle: 'dashed',
    },
    mapPreviewTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginTop: 12,
      textAlign: 'center',
    },
    mapPreviewAddress: {
      fontSize: 14,
      color: colors.textSecondary,
      marginTop: 8,
      textAlign: 'center',
      paddingHorizontal: 16,
    },
    mapPreviewCoords: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      textAlign: 'center',
      fontFamily: 'monospace',
    },
    mapOpenButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      marginTop: 16,
      gap: 6,
    },
    mapOpenButtonText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    mapContainer: {
      marginTop: 12,
    },

    // Admin Settings Modal Styles
    adminSettingsContainer: {
      backgroundColor: colors.surface,
      borderRadius: isSmallScreen ? 16 : 20,
      width: isSmallScreen ? '98%' : '95%',
      maxWidth: isSmallScreen ? '100%' : 600,
      maxHeight: isSmallScreen ? '95%' : '90%',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: isSmallScreen ? 4 : 8 },
      shadowOpacity: 0.3,
      shadowRadius: isSmallScreen ? 8 : 16,
      elevation: isSmallScreen ? 8 : 16,
    },
    adminSettingsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: isSmallScreen ? 16 : 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.primary + '10',
      borderTopLeftRadius: isSmallScreen ? 16 : 20,
      borderTopRightRadius: isSmallScreen ? 16 : 20,
    },
    adminHeaderContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginHorizontal: 16,
    },
    adminIconContainer: {
      width: isSmallScreen ? 44 : 60,
      height: isSmallScreen ? 44 : 60,
      borderRadius: isSmallScreen ? 22 : 30,
      backgroundColor: colors.primary + '15',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: isSmallScreen ? 12 : 16,
    },
    adminTitleContainer: {
      flex: 1,
    },
    adminModalTitle: {
      fontSize: isSmallScreen ? 16 : isMediumScreen ? 18 : 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    adminModalSubtitle: {
      fontSize: isSmallScreen ? 12 : 14,
      color: colors.textMuted,
      lineHeight: isSmallScreen ? 16 : 20,
    },
    adminSaveButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.success,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 4,
    },
    adminSaveButtonText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
      marginLeft: 6,
    },
    currentConfigContainer: {
      backgroundColor: colors.background,
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    configText: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 8,
      lineHeight: 20,
    },
    
    // Neue Admin-Styles
    vacationCard: {
      backgroundColor: colors.background,
      padding: isSmallScreen ? 12 : 16,
      borderRadius: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    vacationHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    vacationUser: {
      fontSize: isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: colors.text,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusBadgeText: {
      fontSize: 12,
      color: '#FFFFFF',
      fontWeight: '500',
    },
    vacationDates: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    vacationReason: {
      fontSize: 14,
      color: colors.text,
      marginBottom: 12,
    },
    vacationActions: {
      flexDirection: 'row',
      gap: 8,
    },
    actionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: 8,
      gap: 4,
    },
    actionButtonText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '500',
    },
    emptyState: {
      alignItems: 'center',
      paddingVertical: 40,
    },
    emptyStateText: {
      fontSize: 16,
      color: colors.textMuted,
      marginTop: 12,
    },
    attendanceCard: {
      backgroundColor: colors.background,
      padding: isSmallScreen ? 12 : 16,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    attendanceHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    attendanceUser: {
      fontSize: isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: colors.text,
    },
    statusIndicator: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    attendanceDetails: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 2,
    },
    attendanceTime: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      fontStyle: 'italic',
    },
    teamCard: {
      backgroundColor: colors.background,
      padding: isSmallScreen ? 12 : 16,
      borderRadius: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    teamHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    teamName: {
      fontSize: isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: colors.text,
    },
    teamStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    teamStatusText: {
      fontSize: 12,
      color: '#FFFFFF',
      fontWeight: '500',
    },
    teamDistrict: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 2,
    },
    teamMembers: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 12,
    },
    statusActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    statusButton: {
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statusButtonText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    
    // Benutzerübersicht Styles
    userOverviewCard: {
      backgroundColor: colors.surface,
      padding: isSmallScreen ? 16 : 20,
      borderRadius: 16,
      marginBottom: 16,
      marginHorizontal: 16,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    userOverviewHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    userBasicInfo: {
      flex: 1,
    },
    userOverviewName: {
      fontSize: isSmallScreen ? 16 : 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    userOverviewEmail: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    userRoleBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
    },
    userRoleBadgeText: {
      fontSize: 12,
      color: '#FFFFFF',
      fontWeight: '600',
    },
    userAssignmentInfo: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 16,
    },
    assignmentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    assignmentLabel: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textSecondary,
      marginLeft: 8,
      marginRight: 8,
      minWidth: 70,
    },
    assignmentValue: {
      fontSize: 14,
      color: colors.text,
      flex: 1,
    },

    // Modern Admin Button Styles
    modernAdminButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: isSmallScreen ? 14 : 16,
      paddingHorizontal: isSmallScreen ? 16 : 20,
      borderRadius: 12,
      marginTop: 12,
      shadowColor: 'rgba(0, 0, 0, 0.1)',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 4,
    },
    
    // Modern Screen Styles
    modernScreen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modernScreenHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 8,
      padding: 20,
      borderRadius: 20,
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modernScreenHeaderIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
      borderWidth: 2,
      borderColor: colors.border,
    },
    modernScreenHeaderText: {
      flex: 1,
    },
    modernScreenTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 4,
      letterSpacing: -0.5,
    },
    modernScreenSubtitle: {
      fontSize: 15,
      color: colors.textMuted,
      fontWeight: '500',
      lineHeight: 22,
    },
    modernScreenAction: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    modernContent: {
      flex: 1,
    },
    modernContentContainer: {
      padding: 16,
    },
    
    // Modern Form Styles
    modernFormCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 24,
      marginBottom: 20,
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modernFormHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 24,
    },
    modernFormIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
      borderWidth: 2,
      borderColor: colors.border,
    },
    modernFormTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    modernFormSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    modernInputGroup: {
      marginBottom: 24,
    },
    modernInputLabel: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 12,
    },
    modernInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 4,
    },
    modernInputIcon: {
      marginRight: 12,
    },
    modernInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      paddingVertical: 16,
      fontWeight: '500',
    },
    modernTextAreaContainer: {
      alignItems: 'flex-start',
      paddingVertical: 12,
    },
    modernTextArea: {
      height: 100,
      textAlignVertical: 'top',
    },
    modernInputHint: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 8,
      fontWeight: '500',
    },
    modernLocationContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    
    // Farb-Management Styles
    formSubLabel: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 16,
      fontStyle: 'italic',
    },
    colorSection: {
      marginBottom: 20,
    },
    colorLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    colorGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 12,
    },
    colorButton: {
      width: 50,
      height: 50,
      borderRadius: 25,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      elevation: 3,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
    },
    colorApplyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 12,
      marginTop: 20,
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    colorApplyButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      marginLeft: 8,
    },
    modernSubmitButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      paddingVertical: 20,
      borderRadius: 16,
      marginBottom: 16,
      elevation: 4,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    modernSubmitButtonText: {
      fontSize: 18,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    modernSubmitNote: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      fontWeight: '500',
    },
    modernButtonIcon: {
      width: isSmallScreen ? 44 : 48,
      height: isSmallScreen ? 44 : 48,
      borderRadius: isSmallScreen ? 22 : 24,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: isSmallScreen ? 12 : 16,
    },
    modernButtonContent: {
      flex: 1,
    },
    modernButtonTitle: {
      color: '#FFFFFF',
      fontSize: isSmallScreen ? 14 : 16,
      fontWeight: '700',
      marginBottom: 2,
    },
    modernButtonSubtitle: {
      color: 'rgba(255, 255, 255, 0.8)',
      fontSize: isSmallScreen ? 11 : 13,
      fontWeight: '500',
    },

    // Premium Modal Styles
    premiumModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    premiumModalContainer: {
      backgroundColor: colors.background,
      borderRadius: 24,
      width: '100%',
      maxWidth: isSmallScreen ? '100%' : 600,
      maxHeight: '90%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 20,
      elevation: 25,
    },
    premiumModalHeader: {
      backgroundColor: colors.primary,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingVertical: 20,
      paddingHorizontal: 24,
      position: 'relative',
    },
    premiumCloseButton: {
      position: 'absolute',
      top: 16,
      right: 16,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 10,
    },
    premiumHeaderContent: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    premiumIconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    premiumTitleContainer: {
      flex: 1,
    },
    premiumModalTitle: {
      fontSize: isSmallScreen ? 20 : 24,
      fontWeight: '800',
      color: '#FFFFFF',
      marginBottom: 4,
    },
    premiumModalSubtitle: {
      fontSize: isSmallScreen ? 14 : 16,
      color: 'rgba(255, 255, 255, 0.8)',
      fontWeight: '500',
    },

    // Premium Vacation Card Styles
    premiumVacationCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      marginBottom: 16,
      marginHorizontal: 16,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 6,
      overflow: 'hidden',
    },
    vacationCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      backgroundColor: colors.background,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    userAvatarContainer: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary + '15',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    vacationUserInfo: {
      flex: 1,
    },
    premiumVacationUser: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    vacationDepartment: {
      fontSize: 13,
      color: colors.textMuted,
    },
    premiumStatusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
    },
    premiumStatusText: {
      fontSize: 12,
      color: '#FFFFFF',
      fontWeight: '600',
    },
    vacationDetails: {
      padding: 16,
    },
    vacationInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 10,
    },
    vacationInfoLabel: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textSecondary,
      marginLeft: 8,
      marginRight: 8,
      minWidth: 80,
    },
    vacationInfoValue: {
      fontSize: 14,
      color: colors.text,
      flex: 1,
    },
    premiumVacationActions: {
      flexDirection: 'row',
      padding: 16,
      gap: 12,
      backgroundColor: colors.background + '80',
    },
    premiumActionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      borderRadius: 10,
      gap: 6,
    },
    premiumActionText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    premiumEmptyState: {
      alignItems: 'center',
      paddingVertical: 60,
      paddingHorizontal: 20,
    },
    emptyIconContainer: {
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 20,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    
    // Team Creation Styles
    addMemberButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      paddingHorizontal: 16,
      backgroundColor: colors.primary + '10',
      borderWidth: 2,
      borderColor: colors.primary + '30',
      borderStyle: 'dashed',
      borderRadius: 12,
      marginBottom: 8,
    },
    addMemberText: {
      fontSize: 14,
      color: colors.primary,
      fontWeight: '600',
      marginLeft: 8,
    },
    memberHint: {
      fontSize: 12,
      color: colors.textMuted,
      fontStyle: 'italic',
      lineHeight: 16,
    },

    // Modern Section Header Styles
    modernSectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderRadius: 16,
      marginBottom: 16,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    sectionIconContainer: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    sectionTextContainer: {
      flex: 1,
    },
    modernSectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    modernSectionSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    modernQuickButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.primary + '15',
      justifyContent: 'center',
      alignItems: 'center',
    },

    // User Selection Modal Styles
    confirmButton: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      backgroundColor: colors.primary,
      borderRadius: 20,
    },
    confirmButtonText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    userSelectionCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      marginBottom: 12,
      marginHorizontal: 16,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    userSelectionCardSelected: {
      borderColor: colors.success,
      backgroundColor: colors.success + '10',
    },
    userSelectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
    },
    userSelectionInfo: {
      flex: 1,
      marginLeft: 12,
    },
    userSelectionName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },
    userSelectionEmail: {
      fontSize: 14,
      color: colors.textMuted,
    },
    selectionIndicator: {
      marginLeft: 12,
    },
    userSelectionDetails: {
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 0,
    },
    userSelectionDetail: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 2,
    },
    
    // Channel Chat Styles
    channelCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      marginBottom: 12,
      borderRadius: 12,
      borderLeftWidth: 4,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    channelIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    channelName: {
      fontSize: 16,
      fontWeight: '600',
      marginBottom: 4,
    },
    channelDescription: {
      fontSize: 14,
    },
    channelBadge: {
      width: 24,
      height: 24,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    smallModalContainer: {
      backgroundColor: '#FFFFFF',
      borderRadius: 16,
      padding: 24,
      margin: 20,
      maxWidth: 320,
      alignSelf: 'center',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 24,
      gap: 12,
    },
    modalButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: 'center',
    },
    
    // Professional Chat Styles
    chatContainer: {
      flex: 1,
    },
    chatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    chatBackButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    chatHeaderInfo: {
      flex: 1,
    },
    chatHeaderTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    chatHeaderSubtitle: {
      fontSize: 14,
      color: 'rgba(255,255,255,0.8)',
      marginTop: 2,
    },
    chatRefreshButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
    },
    chatMessagesContainer: {
      flex: 1,
      backgroundColor: '#F5F5F5',
    },
    chatMessagesContent: {
      paddingVertical: 16,
      paddingHorizontal: 12,
    },
    messageRow: {
      marginBottom: 8,
      flexDirection: 'row',
    },
    myMessageRow: {
      justifyContent: 'flex-end',
    },
    otherMessageRow: {
      justifyContent: 'flex-start',
    },
    messageAvatarContainer: {
      width: 40,
      marginRight: 8,
    },
    messageAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    messageAvatarText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: 'bold',
    },
    messageAvatarSpacer: {
      width: 32,
      height: 32,
    },
    messageBubble: {
      maxWidth: '75%',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 16,
      elevation: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
    },
    myMessageBubble: {
      marginLeft: 'auto',
      borderBottomRightRadius: 4,
    },
    otherMessageBubble: {
      borderBottomLeftRadius: 4,
    },
    messageSender: {
      fontSize: 12,
      fontWeight: '600',
      marginBottom: 4,
    },
    messageText: {
      fontSize: 16,
      lineHeight: 20,
      marginBottom: 4,
    },
    messageTime: {
      fontSize: 12,
      textAlign: 'right',
    },
    // Modern Empty State Styles
    modernChatEmptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingVertical: 60,
    },
    modernEmptyIcon: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 24,
    },
    modernEmptyEmoji: {
      fontSize: 36,
    },
    modernEmptyTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      marginBottom: 8,
      textAlign: 'center',
    },
    modernEmptySubtext: {
      fontSize: 16,
      textAlign: 'center',
      marginBottom: 32,
      lineHeight: 22,
    },
    modernEmptyTips: {
      width: '100%',
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: 'rgba(0,0,0,0.1)',
    },
    modernEmptyTipsTitle: {
      fontSize: 14,
      fontWeight: '600',
      marginBottom: 4,
    },
    modernEmptyTipsText: {
      fontSize: 14,
      lineHeight: 20,
    },
    
    // Legacy Empty State (fallback)
    chatEmptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 60,
    },
    chatEmptyText: {
      fontSize: 18,
      fontWeight: '600',
      marginTop: 16,
      marginBottom: 8,
    },
    chatEmptySubtext: {
      fontSize: 14,
    },
    chatInputContainer: {
      borderTopWidth: 1,
      borderTopColor: 'rgba(0,0,0,0.1)',
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    chatInputRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
    },
    chatInputWrapper: {
      flex: 1,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 8,
      marginRight: 8,
      maxHeight: 100,
    },
    chatInput: {
      fontSize: 16,
      lineHeight: 20,
      maxHeight: 80,
    },
    chatSendButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    
    // Modern Chat Header Styles
    modernChatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
    },
    modernChatBackButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    modernChatHeaderContent: {
      flex: 1,
    },
    modernChatChannelInfo: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernChatChannelIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    modernChatChannelEmoji: {
      fontSize: 20,
    },
    modernChatTitleContainer: {
      flex: 1,
    },
    modernChatHeaderTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      marginBottom: 2,
    },
    modernChatStatusContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernOnlineIndicator: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: 6,
    },
    modernChatHeaderSubtitle: {
      fontSize: 13,
    },
    modernChatHeaderActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernChatActionButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 8,
    },
    
    // Modern Chat Messages Styles
    modernChatMessagesContainer: {
      flex: 1,
    },
    modernChatMessagesContent: {
      paddingVertical: 16,
      paddingHorizontal: 12,
    },
    
    // Modern Channels Modal Styles
    modernChannelsContainer: {
      flex: 1,
    },
    modernChannelsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 16,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
    },
    modernChannelsBackButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    modernChannelsHeaderContent: {
      flex: 1,
    },
    modernChannelsTitle: {
      fontSize: 20,
      fontWeight: 'bold',
    },
    modernChannelsSubtitle: {
      fontSize: 14,
      marginTop: 2,
    },
    modernChannelsAddButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modernChannelsList: {
      flex: 1,
    },
    modernChannelsSection: {
      marginTop: 24,
      paddingHorizontal: 20,
    },
    modernSectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      marginBottom: 16,
    },
    modernChannelCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderRadius: 16,
      marginBottom: 12,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    modernChannelIconContainer: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    modernChannelEmoji: {
      fontSize: 24,
    },
    modernChannelInfo: {
      flex: 1,
    },
    modernChannelName: {
      fontSize: 18,
      fontWeight: '600',
      marginBottom: 4,
    },
    modernChannelDesc: {
      fontSize: 14,
      marginBottom: 8,
    },
    modernChannelMeta: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernChannelStatus: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 12,
      marginRight: 8,
    },
    modernChannelStatusText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '600',
    },
    modernChannelMembers: {
      fontSize: 12,
    },
    modernChannelRight: {
      alignItems: 'center',
    },
    modernMessageBadge: {
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 8,
    },
    modernMessageCount: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: 'bold',
    },
    
    // Modern Create Channel Modal Styles
    modernCreateModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'flex-end',
    },
    modernCreateModalContent: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    modernCreateModal: {
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 0,
      maxHeight: '90%',
    },
    modernCreateHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 24,
      paddingVertical: 20,
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(0,0,0,0.1)',
    },
    modernCreateCloseButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modernCreateTitle: {
      fontSize: 20,
      fontWeight: 'bold',
    },
    modernCreateSection: {
      paddingHorizontal: 24,
      paddingVertical: 16,
    },
    modernCreateSectionTitle: {
      fontSize: 16,
      fontWeight: '600',
      marginBottom: 12,
    },
    modernIconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    modernIconOption: {
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
    },
    modernIconEmoji: {
      fontSize: 24,
    },
    modernIconCheckmark: {
      position: 'absolute',
      top: -2,
      right: -2,
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#FFFFFF',
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.2,
      shadowRadius: 2,
    },
    modernCreateInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: 'rgba(0,0,0,0.1)',
    },
    modernCreateInput: {
      flex: 1,
      fontSize: 16,
      marginLeft: 12,
    },
    modernCreateHint: {
      fontSize: 12,
      marginTop: 8,
      textAlign: 'right',
    },
    modernPrivacyOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: 'rgba(0,0,0,0.1)',
    },
    modernPrivacyLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    modernPrivacyIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    modernPrivacyTitle: {
      fontSize: 16,
      fontWeight: '600',
      marginBottom: 2,
    },
    modernPrivacyDesc: {
      fontSize: 14,
    },
    modernCreateActions: {
      flexDirection: 'row',
      paddingHorizontal: 24,
      paddingVertical: 24,
      gap: 12,
    },
    modernCreateButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
      borderRadius: 12,
    },
    modernCreateCancelButton: {
      borderWidth: 1,
    },
    modernCreatePrimaryButton: {
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    modernCreateButtonText: {
      fontSize: 16,
      fontWeight: '600',
    },
    
    // Member Selection Styles
    membersScrollView: {
      maxHeight: 150,
      marginBottom: 12,
    },
    memberSelectionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 12,
      marginBottom: 8,
    },
    memberAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    memberAvatarText: {
      fontSize: 16,
      fontWeight: 'bold',
    },
    memberInfo: {
      flex: 1,
    },
    memberName: {
      fontSize: 16,
      fontWeight: '600',
      marginBottom: 2,
    },
    memberRole: {
      fontSize: 14,
    },
    memberSelectionIndicator: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: 'rgba(0,0,0,0.2)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    membersEmptyState: {
      alignItems: 'center',
      paddingVertical: 32,
    },
    membersEmptyText: {
      fontSize: 16,
      textAlign: 'center',
      marginTop: 12,
      marginBottom: 16,
    },
    refreshMembersButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      gap: 8,
    },
    refreshMembersText: {
      fontSize: 14,
      fontWeight: '600',
    },
    selectedMembersSummary: {
      padding: 16,
      borderRadius: 12,
      marginTop: 16,
      borderWidth: 1,
      borderColor: 'rgba(0,0,0,0.1)',
    },
    selectedMembersTitle: {
      fontSize: 14,
      fontWeight: '600',
      marginBottom: 8,
    },
    selectedMembersList: {
      fontSize: 14,
      lineHeight: 20,
    },
    
    // Modern Home Screen Styles
    modernScreen: {
      flex: 1,
    },
    modernWelcomeSection: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      margin: 16,
      padding: 20,
      borderRadius: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
    },
    modernWelcomeContent: {
      flex: 1,
    },
    modernWelcomeTitle: {
      fontSize: isVerySmallScreen ? 18 : isSmallScreen ? 20 : 24,
      fontWeight: 'bold',
      color: '#FFFFFF',
      marginBottom: 4,
    },
    modernWelcomeSubtitle: {
      fontSize: isVerySmallScreen ? 13 : isSmallScreen ? 14 : 16,
      color: 'rgba(255,255,255,0.8)',
    },
    modernWelcomeIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modernStatsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: 16,
      marginBottom: 16,
      gap: 12,
    },
    modernStatCard: {
      width: isVerySmallScreen ? '100%' : isSmallScreen ? '47%' : '48%',
      padding: 16,
      borderRadius: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      position: 'relative',
    },
    modernStatIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 12,
    },
    modernStatContent: {
      marginBottom: 8,
    },
    modernStatNumber: {
      fontSize: isVerySmallScreen ? 24 : isSmallScreen ? 28 : 32,
      fontWeight: 'bold',
      marginBottom: 4,
    },
    modernStatLabel: {
      fontSize: isVerySmallScreen ? 13 : isSmallScreen ? 14 : 16,
      fontWeight: '500',
    },
    modernStatBadge: {
      position: 'absolute',
      top: 12,
      right: 12,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    modernStatBadgeText: {
      fontSize: 10,
      fontWeight: '600',
      color: '#FFFFFF',
    },
    
    // Modern Activity Section Styles
    modernActivitySection: {
      borderRadius: 16,
      padding: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    modernSectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    modernSectionTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernSectionIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    modernSectionTitle: {
      fontSize: isVerySmallScreen ? 16 : isSmallScreen ? 18 : 20,
      fontWeight: 'bold',
    },
    modernSectionAction: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      gap: 4,
    },
    modernSectionActionText: {
      fontSize: 12,
      fontWeight: '600',
    },
    modernEmptyState: {
      alignItems: 'center',
      paddingVertical: 32,
    },
    modernEmptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    modernEmptyTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      marginBottom: 8,
    },
    modernEmptySubtext: {
      fontSize: 14,
      textAlign: 'center',
    },
    
    // Modern Team Management Styles
    modernTeamHeader: {
      backgroundColor: colors.surface,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 16,
      borderRadius: 16,
      padding: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    modernTeamHeaderContent: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
    },
    modernTeamIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    modernTeamTitleContainer: {
      flex: 1,
    },
    modernTeamTitle: {
      fontSize: isVerySmallScreen ? 18 : isSmallScreen ? 20 : 24,
      fontWeight: 'bold',
      marginBottom: 4,
    },
    modernTeamSubtitle: {
      fontSize: isVerySmallScreen ? 13 : isSmallScreen ? 14 : 16,
    },
    modernTeamActions: {
      flexDirection: 'row',
      gap: 8,
    },
    modernActionButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
    },
    
    // Modern Section Styles
    modernSectionContainer: {
      borderRadius: 16,
      padding: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    modernSectionBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    modernSectionBadgeText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    
    // Modern Teams Grid
    modernTeamsGrid: {
      gap: 12,
    },
    modernTeamCard: {
      padding: 16,
      borderRadius: 12,
      elevation: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
    },
    modernTeamCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    modernTeamStatusIndicator: {
      width: 12,
      height: 12,
      borderRadius: 6,
      marginRight: 8,
    },
    modernTeamCardTitle: {
      fontSize: 16,
      fontWeight: 'bold',
    },
    modernTeamCardDistrict: {
      fontSize: 14,
      marginBottom: 12,
    },
    modernTeamCardStats: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modernTeamStat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    modernTeamStatText: {
      fontSize: 12,
      fontWeight: '500',
    },
    modernTeamStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    modernTeamStatusText: {
      fontSize: 11,
      fontWeight: '600',
    },
    
    // Modern Status Groups
    modernStatusGroup: {
      borderRadius: 16,
      padding: 16,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    modernStatusHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    modernStatusTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    modernStatusIndicator: {
      width: 12,
      height: 12,
      borderRadius: 6,
      marginRight: 12,
    },
    modernStatusTitle: {
      fontSize: 18,
      fontWeight: 'bold',
    },
    modernStatusBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    modernStatusBadgeText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: '#FFFFFF',
    },
    
    // Modern Users Grid
    modernUsersGrid: {
      gap: 12,
    },
    modernUserCard: {
      padding: 16,
      borderRadius: 12,
      elevation: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      position: 'relative',
    },
    modernUserCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    modernUserAvatar: {
      position: 'relative',
      marginRight: 12,
    },
    modernUserAvatarImage: {
      width: 48,
      height: 48,
      borderRadius: 24,
    },
    modernUserAvatarPlaceholder: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modernUserAvatarText: {
      fontSize: 18,
      fontWeight: 'bold',
    },
    modernUserStatusDot: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: '#FFFFFF',
    },
    modernUserInfo: {
      flex: 1,
    },
    modernUserName: {
      fontSize: 16,
      fontWeight: 'bold',
      marginBottom: 2,
    },
    modernUserRole: {
      fontSize: 14,
    },
    modernUserDetails: {
      gap: 6,
    },
    modernUserDetailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    modernUserDetailText: {
      fontSize: 13,
      fontWeight: '500',
    },
    modernUserActions: {
      position: 'absolute',
      top: 12,
      right: 12,
      flexDirection: 'row',
      gap: 8,
    },
    modernActionBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 2,
    },
    
    // Voice Message Styles
    voiceButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 8,
    },
    voiceRecordingIndicator: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 8,
      borderRadius: 12,
      marginHorizontal: 12,
    },
    voiceRecordingContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    recordingPulse: {
      width: 12,
      height: 12,
      borderRadius: 6,
      opacity: 0.8,
    },
    recordingText: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
    },
    voiceCompleteButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    voiceCancelButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    voiceMessageContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      marginVertical: 4,
      gap: 12,
    },
    voicePlayButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    voiceMessageInfo: {
      flex: 1,
    },
    voiceMessageText: {
      fontSize: 14,
      fontWeight: '600',
      marginBottom: 2,
    },
    voiceMessageDuration: {
      fontSize: 12,
    },
    voiceWaveform: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 24,
      paddingHorizontal: 8,
      borderRadius: 12,
      gap: 2,
    },
    voiceWaveBar: {
      width: 2,
      borderRadius: 1,
      minHeight: 4,
    },
    
    // Modern Chat Message Styles
    modernMessageRow: {
      marginBottom: 6,
      flexDirection: 'row',
      paddingHorizontal: 4,
    },
    modernMyMessageRow: {
      justifyContent: 'flex-end',
    },
    modernOtherMessageRow: {
      justifyContent: 'flex-start',
    },
    modernMessageAvatarContainer: {
      width: 36,
      marginRight: 8,
      alignItems: 'center',
    },
    modernMessageAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 1,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
    },
    modernMessageAvatarText: {
      fontSize: 14,
      fontWeight: 'bold',
    },
    modernMessageAvatarSpacer: {
      width: 32,
      height: 32,
    },
    modernMessageBubble: {
      maxWidth: '78%',
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginHorizontal: 4,
    },
    modernMyMessageBubble: {
      marginLeft: 'auto',
    },
    modernOtherMessageBubble: {
      marginRight: 'auto',
    },
    
    // Modern Voice Message Styles
    modernVoiceMessageContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      marginVertical: 2,
    },
    modernVoicePlayButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 2,
    },
    modernVoiceContent: {
      flex: 1,
    },
    modernVoiceWaveform: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 32,
      paddingHorizontal: 12,
      borderRadius: 16,
      marginBottom: 8,
      gap: 2,
    },
    modernVoiceWaveBar: {
      width: 3,
      borderRadius: 1.5,
      minHeight: 4,
    },
    modernVoiceInfo: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    modernVoiceLabel: {
      fontSize: 13,
      fontWeight: '600',
    },
    modernVoiceDuration: {
      fontSize: 12,
      fontWeight: '500',
    },
    
    // Team Übersicht Styles
    sectionTitle: {
      fontSize: isSmallScreen ? 16 : 18,
      fontWeight: '700',
      color: colors.text,
      marginVertical: 16,
      marginHorizontal: 16,
    },
    teamCard: {
      backgroundColor: colors.surface,
      marginHorizontal: 16,
      marginBottom: 16,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    teamHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 8,
    },
    teamNameSection: {
      flex: 1,
    },
    teamName: {
      fontSize: isSmallScreen ? 16 : 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    teamDistrict: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    teamMemberCount: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 12,
    },
    teamMembersContainer: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 12,
    },
    teamMemberItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 6,
    },
    memberStatusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: 8,
    },
    memberName: {
      flex: 1,
      fontSize: 14,
      color: colors.text,
      fontWeight: '500',
    },
    memberStatus: {
      fontSize: 12,
      color: colors.textMuted,
    },
    iconPreview: {
      width: 80,
      height: 80,
      borderRadius: 16,
      overflow: 'hidden',
      position: 'relative',
    },
    iconPreviewImage: {
      width: '100%',
      height: '100%',
      borderRadius: 16,
    },
    photoOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.4)',
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 16,
    },
    iconUploadButton: {
      width: 80,
      height: 80,
      borderRadius: 16,
      backgroundColor: colors.background,
      borderWidth: 2,
      borderColor: colors.border,
      borderStyle: 'dashed',
      justifyContent: 'center',
      alignItems: 'center',
    },
    iconUploadText: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 4,
      maxWidth: 70,
    },
  });

  const renderHomeScreen = () => (
    <ScrollView 
      style={[dynamicStyles.modernScreen, { backgroundColor: colors.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 20 }}
    >
      {/* Modern Welcome Section */}
      <View style={[dynamicStyles.modernWelcomeSection, { backgroundColor: colors.primary }]}>
        <View style={dynamicStyles.modernWelcomeContent}>
          <Text style={dynamicStyles.modernWelcomeTitle}>
            Willkommen zurück, {user?.username || 'Admin'}
          </Text>
          <Text style={dynamicStyles.modernWelcomeSubtitle}>
            {new Date().toLocaleDateString('de-DE', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </Text>
        </View>
        <View style={[dynamicStyles.modernWelcomeIcon, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
          <Ionicons name="shield-checkmark" size={32} color="#FFFFFF" />
        </View>
      </View>

      {/* Modern Stats Grid */}
      <View style={dynamicStyles.modernStatsGrid}>
        {/* Vorfälle Card */}
        <TouchableOpacity 
          style={[dynamicStyles.modernStatCard, { backgroundColor: colors.surface }]}
          onPress={openAllIncidentsModal}
          activeOpacity={0.8}
        >
          <View style={[dynamicStyles.modernStatIcon, { backgroundColor: colors.error + '15' }]}>
            <Ionicons name="alert-circle" size={28} color={colors.error} />
          </View>
          <View style={dynamicStyles.modernStatContent}>
            <Text style={[dynamicStyles.modernStatNumber, { color: colors.text }]}>
              {recentIncidents.length}
            </Text>
            <Text style={[dynamicStyles.modernStatLabel, { color: colors.textSecondary }]}>
              Aktuelle Vorfälle
            </Text>
          </View>
          <View style={[dynamicStyles.modernStatBadge, { backgroundColor: colors.error }]}>
            <Text style={dynamicStyles.modernStatBadgeText}>
              +{recentIncidents.filter(i => new Date(i.created_at) > new Date(Date.now() - 24*60*60*1000)).length}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Team Card */}
        <TouchableOpacity 
          style={[dynamicStyles.modernStatCard, { backgroundColor: colors.surface }]}
          onPress={() => setActiveTab('team')}
          activeOpacity={0.8}
        >
          <View style={[dynamicStyles.modernStatIcon, { backgroundColor: colors.primary + '15' }]}>
            <Ionicons name="people" size={28} color={colors.primary} />
          </View>
          <View style={dynamicStyles.modernStatContent}>
            <Text style={[dynamicStyles.modernStatNumber, { color: colors.text }]}>
              {Object.values(usersByStatus).flat().length}
            </Text>
            <Text style={[dynamicStyles.modernStatLabel, { color: colors.textSecondary }]}>
              Team Mitglieder
            </Text>
          </View>
          <View style={[dynamicStyles.modernStatBadge, { backgroundColor: colors.success }]}>
            <Text style={dynamicStyles.modernStatBadgeText}>
              {Object.values(usersByStatus).flat().filter(u => u.status === 'Im Dienst').length} aktiv
            </Text>
          </View>
        </TouchableOpacity>

        {/* Berichte Card */}
        <TouchableOpacity 
          style={[dynamicStyles.modernStatCard, { backgroundColor: colors.surface }]}
          onPress={() => setActiveTab('berichte')}
          activeOpacity={0.8}
        >
          <View style={[dynamicStyles.modernStatIcon, { backgroundColor: colors.success + '15' }]}>
            <Ionicons name="document-text" size={28} color={colors.success} />
          </View>
          <View style={dynamicStyles.modernStatContent}>
            <Text style={[dynamicStyles.modernStatNumber, { color: colors.text }]}>
              {reports.length}
            </Text>
            <Text style={[dynamicStyles.modernStatLabel, { color: colors.textSecondary }]}>
              Berichte Heute
            </Text>
          </View>
          <View style={[dynamicStyles.modernStatBadge, { backgroundColor: colors.warning }]}>
            <Text style={dynamicStyles.modernStatBadgeText}>
              {reports.filter(r => r.status === 'submitted').length} neu
            </Text>
          </View>
        </TouchableOpacity>

        {/* Nachrichten Card */}
        <TouchableOpacity 
          style={[dynamicStyles.modernStatCard, { backgroundColor: colors.surface }]}
          onPress={() => setActiveTab('chat')}
          activeOpacity={0.8}
        >
          <View style={[dynamicStyles.modernStatIcon, { backgroundColor: colors.secondary + '15' }]}>
            <Ionicons name="chatbubbles" size={28} color={colors.secondary} />
          </View>
          <View style={dynamicStyles.modernStatContent}>
            <Text style={[dynamicStyles.modernStatNumber, { color: colors.text }]}>
              {Object.values(channelMessages).flat().length}
            </Text>
            <Text style={[dynamicStyles.modernStatLabel, { color: colors.textSecondary }]}>
              Nachrichten
            </Text>
          </View>
          <View style={[dynamicStyles.modernStatBadge, { backgroundColor: colors.secondary }]}>
            <Text style={dynamicStyles.modernStatBadgeText}>Neu</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Modern Recent Activity Section */}
      <View style={[dynamicStyles.modernActivitySection, { backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 16 }]}>
        <View style={dynamicStyles.modernSectionHeader}>
          <View style={dynamicStyles.modernSectionTitleContainer}>
            <View style={[dynamicStyles.modernSectionIcon, { backgroundColor: colors.primary + '15' }]}>
              <Ionicons name="time" size={20} color={colors.primary} />
            </View>
            <Text style={[dynamicStyles.modernSectionTitle, { color: colors.text }]}>
              Aktuelle Vorfälle
            </Text>
          </View>
          <TouchableOpacity 
            onPress={openAllIncidentsModal}
            style={[dynamicStyles.modernSectionAction, { backgroundColor: colors.primary + '10' }]}
          >
            <Text style={[dynamicStyles.modernSectionActionText, { color: colors.primary }]}>
              Alle anzeigen
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.primary} />
          </TouchableOpacity>
        </View>
        
        {recentIncidents.length === 0 ? (
          <View style={dynamicStyles.modernEmptyState}>
            <View style={[dynamicStyles.modernEmptyIcon, { backgroundColor: colors.success + '15' }]}>
              <Ionicons name="shield-checkmark" size={32} color={colors.success} />
            </View>
            <Text style={[dynamicStyles.modernEmptyTitle, { color: colors.text }]}>
              Alles ruhig
            </Text>
            <Text style={[dynamicStyles.modernEmptySubtext, { color: colors.textSecondary }]}>
              Keine aktuellen Vorfälle gemeldet
            </Text>
          </View>
        ) : (
          <>
            <Text style={[dynamicStyles.emptySubtext, { marginBottom: 12, textAlign: 'center' }]}>
              🚨 Neuester Vorfall
            </Text>
            
            {/* Show only the most recent incident */}
            {recentIncidents.slice(0, 1).map((incident, index) => (
              <TouchableOpacity 
                key={incident.id || index} 
                style={[dynamicStyles.incidentCard, 
                  { borderLeftColor: getPriorityColor(incident.priority) }
                ]}
                onPress={() => {
                  console.log('🔍 Incident clicked:', incident);
                  console.log('🔍 Setting selectedIncident and opening 🚨 Vorfall Details modal');
                  setSelectedIncident(incident);
                  setShowIncidentDetailModal(true);
                  console.log('🔍 🚨 Vorfall Details modal should now be visible');
                }}
              >
                <View style={[dynamicStyles.incidentIcon, 
                  { backgroundColor: getPriorityColor(incident.priority) + '20' }
                ]}>
                  <Ionicons name="warning" size={24} color={getPriorityColor(incident.priority)} />
                </View>
                <View style={dynamicStyles.incidentContent}>
                  <Text style={dynamicStyles.incidentTitle}>
                    {incident.title}
                  </Text>
                  <Text style={dynamicStyles.incidentTime}>
                    🕒 {incident.created_at ? 
                      new Date(incident.created_at).toLocaleString('de-DE') : 
                      'Unbekannte Zeit'
                    }
                  </Text>
                  <Text style={[dynamicStyles.incidentTime, { color: colors.textMuted }]}>
                    📍 {incident.address || incident.location || 'Unbekannter Ort'}
                  </Text>
                </View>
                {/* Karten-Button komplett entfernt */}
              </TouchableOpacity>
            ))}

            {recentIncidents.length > 1 && (
              <Text style={[dynamicStyles.emptySubtext, { textAlign: 'center', marginTop: 8 }]}>
                ... und {recentIncidents.length - 1} weitere Vorfall{recentIncidents.length - 1 !== 1 ? 'e' : ''}
              </Text>
            )}
          </>
        )}
      </View>

      {/* Bürgerdatenbank Category */}
      <TouchableOpacity 
        style={dynamicStyles.card}
        onPress={() => setActiveTab('database')}
        activeOpacity={0.8}
      >
        <View style={dynamicStyles.cardHeader}>
          <Ionicons name="people" size={24} color={colors.secondary} />
          <Text style={dynamicStyles.cardTitle}>Bürgerdatenbank</Text>
          <View style={dynamicStyles.cardHeaderRight}>
            <View style={[dynamicStyles.statusBadge, { backgroundColor: colors.warning + '20', borderColor: colors.warning }]}>
              <Text style={[dynamicStyles.statusBadgeText, { color: colors.warning }]}>
                {personStats.missing_persons}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </View>
        </View>
        
        <View style={dynamicStyles.summaryRow}>
          <View style={dynamicStyles.summaryItem}>
            <Text style={[dynamicStyles.summaryNumber, { color: colors.text }]}>
              {personStats.total_persons}
            </Text>
            <Text style={dynamicStyles.summaryLabel}>Gesamt</Text>
          </View>
          <View style={dynamicStyles.summaryItem}>
            <Text style={[dynamicStyles.summaryNumber, { color: colors.warning }]}>
              {personStats.missing_persons}
            </Text>
            <Text style={dynamicStyles.summaryLabel}>Vermisst</Text>
          </View>
          <View style={dynamicStyles.summaryItem}>
            <Text style={[dynamicStyles.summaryNumber, { color: colors.error }]}>
              {personStats.wanted_persons}
            </Text>
            <Text style={dynamicStyles.summaryLabel}>Gesucht</Text>
          </View>
          <View style={dynamicStyles.summaryItem}>
            <Text style={[dynamicStyles.summaryNumber, { color: colors.success }]}>
              {personStats.found_persons}
            </Text>
            <Text style={dynamicStyles.summaryLabel}>Gefunden</Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* Team Chat - nur für Team-Mitglieder */}
      {userTeam && (
        <TouchableOpacity 
          style={dynamicStyles.card}
          onPress={() => setShowTeamChatModal(true)}
          activeOpacity={0.8}
        >
          <View style={dynamicStyles.cardHeader}>
            <Ionicons name="chatbubbles" size={24} color={colors.success} />
            <Text style={dynamicStyles.cardTitle}>Team Chat</Text>
            <View style={dynamicStyles.cardHeaderRight}>
              <View style={[dynamicStyles.statusBadge, { backgroundColor: colors.success + '20', borderColor: colors.success }]}>
                <Text style={[dynamicStyles.statusBadgeText, { color: colors.success }]}>
                  {userTeam.name}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </View>
          </View>
          
          <View style={dynamicStyles.summaryRow}>
            <View style={dynamicStyles.summaryItem}>
              <Text style={[dynamicStyles.summaryNumber, { color: colors.success }]}>
                {userTeam.members?.length || 0}
              </Text>
              <Text style={dynamicStyles.summaryLabel}>Mitglieder</Text>
            </View>
            <View style={dynamicStyles.summaryItem}>
              <Text style={[dynamicStyles.summaryNumber, { color: colors.primary }]}>
                {chatMessages.length}
              </Text>
              <Text style={dynamicStyles.summaryLabel}>Nachrichten</Text>
            </View>
          </View>
        </TouchableOpacity>
      )}

      <View style={{ height: 20 }} />
    </ScrollView>
  );

  // Render chat screen function - Back to DiscordMessages with fixed users
  const renderChatScreen = () => {
    return (
      <DiscordMessages 
        user={user || { username: 'Test Beamter', id: 'test-123' }}
        token={token || 'demo-token'}
        selectedChannel="allgemein"
        theme={{ colors, isDarkMode }}
        usersByStatus={usersByStatus}
      />
    );
  };
  const renderIncidentScreen = () => {
    console.log('🔍 Rendering incident screen...');
    console.log('🔍 User:', user);
    console.log('🔍 Incident form data:', incidentFormData);
    
    return (
      <View style={dynamicStyles.content}>
        <View style={dynamicStyles.screenHeader}>
          <Text style={dynamicStyles.screenTitle}>🚨 Vorfall melden</Text>
        </View>

        <ScrollView style={dynamicStyles.form} showsVerticalScrollIndicator={false}>
          {/* Debug Info */}
          <View style={{ padding: 12, backgroundColor: '#f0f0f0', borderRadius: 8, marginBottom: 16 }}>
            <Text style={{ fontSize: 12, color: '#666' }}>
              DEBUG: Incident Screen geladen ✅
            </Text>
            <Text style={{ fontSize: 12, color: '#666' }}>
              User: {user?.username || 'Nicht eingeloggt'}
            </Text>
          </View>

          <View style={dynamicStyles.formGroup}>
            <Text style={dynamicStyles.formLabel}>Art des Vorfalls *</Text>
            <TextInput
              style={dynamicStyles.formInput}
              placeholder="z.B. Verkehrsunfall, Diebstahl, Ruhestörung"
              placeholderTextColor={colors.textMuted}
              value={incidentFormData.title}
              onChangeText={(value) => setIncidentFormData(prev => ({ ...prev, title: value }))}
            />
          </View>

          <View style={dynamicStyles.formGroup}>
            <Text style={dynamicStyles.formLabel}>Beschreibung *</Text>
            <TextInput
              style={[dynamicStyles.formInput, dynamicStyles.textArea]}
              placeholder="Detaillierte Beschreibung des Vorfalls"
              placeholderTextColor={colors.textMuted}
              value={incidentFormData.description}
              onChangeText={(value) => setIncidentFormData(prev => ({ ...prev, description: value }))}
              multiline
              numberOfLines={4}
            />
          </View>

          <View style={dynamicStyles.formGroup}>
            <Text style={dynamicStyles.formLabel}>📍 Standort</Text>
            <View style={dynamicStyles.locationInput}>
              <TextInput
                style={[dynamicStyles.formInput, { flex: 1 }]}
                placeholder="Koordinaten (automatisch)"
                placeholderTextColor={colors.textMuted}
                value={incidentFormData.location}
                editable={false}
              />
              <TouchableOpacity style={dynamicStyles.locationButton} onPress={useCurrentLocationForIncident}>
                <Ionicons name="location" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={dynamicStyles.formGroup}>
            <Text style={dynamicStyles.formLabel}>🏠 Adresse</Text>
            <TextInput
              style={dynamicStyles.formInput}
              placeholder="Straße, Hausnummer, PLZ Ort"
              placeholderTextColor={colors.textMuted}
              value={incidentFormData.address}
              onChangeText={(value) => setIncidentFormData(prev => ({ ...prev, address: value }))}
            />
          </View>

          <View style={dynamicStyles.formGroup}>
            <Text style={dynamicStyles.formLabel}>⚠️ Priorität</Text>
            <View style={dynamicStyles.priorityButtons}>
              {['low', 'medium', 'high'].map(priority => (
                <TouchableOpacity
                  key={priority}
                  style={[
                    dynamicStyles.priorityButton,
                    incidentFormData.priority === priority && dynamicStyles.priorityButtonActive
                  ]}
                  onPress={() => setIncidentFormData(prev => ({ ...prev, priority }))}
                >
                  <Text style={[
                    dynamicStyles.priorityButtonText,
                    incidentFormData.priority === priority && dynamicStyles.priorityButtonTextActive
                  ]}>
                    {priority === 'low' ? '🟢 Niedrig' : 
                     priority === 'medium' ? '🟡 Mittel' : 
                     '🔴 Hoch'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity 
            style={[dynamicStyles.submitButton, sendingMessage && dynamicStyles.submitButtonDisabled]}
            onPress={() => {
              console.log('🔍 Submit button pressed');
              console.log('🔍 Form data:', incidentFormData);
              submitIncidentForm();
            }}
            disabled={sendingMessage}
          >
            {sendingMessage ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="send" size={20} color="#FFFFFF" />
                <Text style={dynamicStyles.submitButtonText}>Vorfall melden</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={dynamicStyles.submitNote}>
            📡 Der Vorfall wird sofort an alle verfügbaren Beamte übertragen
          </Text>

          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    );
  };

  const renderAdminScreen = () => (
    <View style={dynamicStyles.modernScreen}>
      {/* MODERNER ADMIN HEADER */}
      <View style={dynamicStyles.modernScreenHeader}>
        <View style={dynamicStyles.modernScreenHeaderIcon}>
          <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
        </View>
        <View style={dynamicStyles.modernScreenHeaderText}>
          <Text style={dynamicStyles.modernScreenTitle}>Admin-Dashboard</Text>
          <Text style={dynamicStyles.modernScreenSubtitle}>
            Systemverwaltung und Konfiguration
          </Text>
        </View>
        <TouchableOpacity 
          style={[dynamicStyles.modernScreenAction, { backgroundColor: colors.success }]}
          onPress={() => {
            Alert.alert('ℹ️ Hilfe', 'Admin-Dashboard für Systemverwaltung, Benutzerverwaltung und App-Konfiguration.');
          }}
        >
          <Ionicons name="help-circle" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={dynamicStyles.modernContent}
        contentContainerStyle={dynamicStyles.modernContentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* MODERNE ADMIN CARDS */}
        <TouchableOpacity 
          style={dynamicStyles.modernFormCard}
          onPress={() => setShowAdminSettingsModal(true)}
          activeOpacity={0.8}
        >
          <View style={dynamicStyles.modernFormHeader}>
            <View style={[dynamicStyles.modernFormIcon, { backgroundColor: colors.primary + '15' }]}>
              <Ionicons name="settings" size={28} color={colors.primary} />
            </View>
            <View>
              <Text style={dynamicStyles.modernFormTitle}>App-Konfiguration</Text>
              <Text style={dynamicStyles.modernFormSubtitle}>Name, Branding und Einstellungen verwalten</Text>
            </View>
          </View>
          <View style={dynamicStyles.modernInputGroup}>
            <Text style={dynamicStyles.modernInputLabel}>Verfügbare Einstellungen:</Text>
            <Text style={dynamicStyles.modernInputHint}>
              • App-Name und Untertitel{'\n'}
              • Organisationsname{'\n'}
              • Farb-Schema{'\n'}
              • Logo und Branding
            </Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={dynamicStyles.modernFormCard}
          onPress={() => setShowAddUserModal(true)}
          activeOpacity={0.8}
        >
          <View style={dynamicStyles.modernFormHeader}>
            <View style={[dynamicStyles.modernFormIcon, { backgroundColor: colors.success + '15' }]}>
              <Ionicons name="people" size={28} color={colors.success} />
            </View>
            <View>
              <Text style={dynamicStyles.modernFormTitle}>Benutzerverwaltung</Text>
              <Text style={dynamicStyles.modernFormSubtitle}>Team-Mitglieder hinzufügen und verwalten</Text>
            </View>
          </View>
          <View style={dynamicStyles.modernInputGroup}>
            <Text style={dynamicStyles.modernInputLabel}>Benutzer-Funktionen:</Text>
            <Text style={dynamicStyles.modernInputHint}>
              • Neue Polizeibeamte hinzufügen{'\n'}
              • Rollen und Berechtigungen verwalten{'\n'}
              • Account-Status überwachen{'\n'}
              • Team-Zuordnungen verwalten
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={dynamicStyles.modernFormCard}
          onPress={() => {
            Alert.alert('📊 System-Status', 'Datenbankstatus: ✅ Verbunden\nBenutzer online: ' + Object.keys(usersByStatus).length + '\nServer: ✅ Läuft stabil');
          }}
          activeOpacity={0.8}
        >
          <View style={dynamicStyles.modernFormHeader}>
            <View style={[dynamicStyles.modernFormIcon, { backgroundColor: colors.accent + '15' }]}>
              <Ionicons name="stats-chart" size={28} color={colors.accent} />
            </View>
            <View>
              <Text style={dynamicStyles.modernFormTitle}>System-Überwachung</Text>
              <Text style={dynamicStyles.modernFormSubtitle}>Server-Status und Performance</Text>
            </View>
          </View>
          <View style={dynamicStyles.modernInputGroup}>
            <Text style={dynamicStyles.modernInputLabel}>System-Info:</Text>
            <Text style={dynamicStyles.modernInputHint}>
              • Server-Performance{'\n'}
              • Datenbank-Status{'\n'}
              • Aktive Verbindungen{'\n'}
              • Speicherverbrauch
            </Text>
          </View>
        </TouchableOpacity>

          <TouchableOpacity 
            style={[dynamicStyles.modernAdminButton, { backgroundColor: colors.primary }]}
            onPress={() => {
              setShowVacationManagementModal(true);
              loadPendingVacations();
            }}
          >
            <View style={dynamicStyles.modernButtonIcon}>
              <Ionicons name="calendar" size={24} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernButtonContent}>
              <Text style={dynamicStyles.modernButtonTitle}>📅 Urlaubsanträge</Text>
              <Text style={dynamicStyles.modernButtonSubtitle}>Anträge genehmigen/ablehnen</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[dynamicStyles.modernAdminButton, { backgroundColor: '#8B5CF6' }]}
            onPress={() => {
              setShowAttendanceModal(true);
              loadAttendanceList();
            }}
          >
            <View style={dynamicStyles.modernButtonIcon}>
              <Ionicons name="people" size={24} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernButtonContent}>
              <Text style={dynamicStyles.modernButtonTitle}>👥 Anwesenheitsliste</Text>
              <Text style={dynamicStyles.modernButtonSubtitle}>Wer ist im Dienst</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[dynamicStyles.modernAdminButton, { backgroundColor: '#F59E0B' }]}
            onPress={() => {
              setShowTeamStatusModal(true);
              loadTeamStatus();
            }}
          >
            <View style={dynamicStyles.modernButtonIcon}>
              <Ionicons name="shield" size={24} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernButtonContent}>
              <Text style={dynamicStyles.modernButtonTitle}>🚔 Gruppenstatusanzeige</Text>
              <Text style={dynamicStyles.modernButtonSubtitle}>Team-Status verwalten</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[dynamicStyles.modernAdminButton, { backgroundColor: '#EF4444' }]}
            onPress={() => {
              setShowUserOverviewModal(true);
              loadUserOverview();
            }}
          >
            <View style={dynamicStyles.modernButtonIcon}>
              <Ionicons name="analytics" size={24} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernButtonContent}>
              <Text style={dynamicStyles.modernButtonTitle}>👥 Benutzerübersicht</Text>
              <Text style={dynamicStyles.modernButtonSubtitle}>Team & Bezirk Übersicht</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity 
            style={[dynamicStyles.modernAdminButton, { backgroundColor: '#06B6D4' }]}
            onPress={() => {
              // Direkt Team-Creation Modal öffnen
              setNewTeamData({ name: '', description: '', district: '', max_members: 6, selectedMembers: [] });
              setShowAddTeamModal(true);
              loadUserOverview(); // Lade verfügbare Benutzer
            }} 
          >
            <View style={dynamicStyles.modernButtonIcon}>
              <Ionicons name="add-circle" size={24} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernButtonContent}>
              <Text style={dynamicStyles.modernButtonTitle}>👥 Neues Team erstellen</Text>
              <Text style={dynamicStyles.modernButtonSubtitle}>Team-Management</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );

  const renderMyTeamScreen = () => {
    const myTeamMembers = Object.values(usersByStatus).flat().filter(member => 
      member.team === user?.team
    );

    return (
      <View style={dynamicStyles.content}>
        <View style={dynamicStyles.screenHeader}>
          <Text style={dynamicStyles.screenTitle}>👥 {user?.team}</Text>
          <Text style={dynamicStyles.screenSubtitle}>{myTeamMembers.length} Mitglieder</Text>
        </View>

        <ScrollView style={dynamicStyles.teamList}>
          {myTeamMembers.map((member) => (
            <View key={member.id} style={dynamicStyles.teamMemberCard}>
              <View style={dynamicStyles.memberInfo}>
                <View style={dynamicStyles.memberPhotoContainer}>
                  {member.photo ? (
                    <Image source={{ uri: member.photo }} style={dynamicStyles.memberPhoto} />
                  ) : (
                    <View style={dynamicStyles.memberPhotoPlaceholder}>
                      <Ionicons name="person" size={20} color={colors.textMuted} />
                    </View>
                  )}
                </View>
                
                <View style={dynamicStyles.memberDetails}>
                  <Text style={dynamicStyles.memberName}>{member.username}</Text>
                  <Text style={dynamicStyles.memberRank}>
                    🎖️ {member.rank || 'Beamter'} • 🆔 {member.service_number || 'N/A'}
                  </Text>
                </View>
                
                <View style={dynamicStyles.statusIndicator}>
                  <View style={[
                    dynamicStyles.statusDot, 
                    { backgroundColor: getStatusColor(member.status || 'Im Dienst') }
                  ]} />
                  <Text style={dynamicStyles.statusText}>
                    {member.status || 'Im Dienst'}
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderTeamScreen = () => (
    <ScrollView 
      style={[dynamicStyles.modernScreen, { backgroundColor: colors.background }]}
      refreshControl={<RefreshControl refreshing={teamLoading} onRefresh={() => {
        loadUsersByStatus();
        loadTeamStatus();
      }} />}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 20 }}
    >
      {/* Modern Team Header */}
      <View style={[dynamicStyles.modernTeamHeader, { backgroundColor: colors.surface }]}>
        <View style={dynamicStyles.modernTeamHeaderContent}>
          <View style={[dynamicStyles.modernTeamIcon, { backgroundColor: colors.primary + '15' }]}>
            <Ionicons name="people" size={28} color={colors.primary} />
          </View>
          <View style={dynamicStyles.modernTeamTitleContainer}>
            <Text style={[dynamicStyles.modernTeamTitle, { color: colors.text }]}>
              Team Management
            </Text>
            <Text style={[dynamicStyles.modernTeamSubtitle, { color: colors.textSecondary }]}>
              {Object.values(usersByStatus).flat().length} Mitglieder • {Object.values(usersByStatus).flat().filter(u => u.status === 'Im Dienst').length} aktiv
            </Text>
          </View>
        </View>
        
        <View style={dynamicStyles.modernTeamActions}>
          {/* Chat-Symbol */}
          <TouchableOpacity 
            style={[dynamicStyles.modernActionButton, { backgroundColor: colors.secondary }]}
            onPress={() => setShowChannelChatModal(true)}
          >
            <Ionicons name="chatbubbles" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          
          {user?.role === 'admin' && (
            <TouchableOpacity 
              style={[dynamicStyles.modernActionButton, { backgroundColor: colors.primary }]}
              onPress={() => setShowAddUserModal(true)}
            >
              <Ionicons name="person-add" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}
          
          <TouchableOpacity 
            style={[dynamicStyles.modernActionButton, { backgroundColor: colors.textMuted + '20' }]}
            onPress={() => {
              loadUsersByStatus();
              loadTeamStatus();
            }}
          >
            <Ionicons name="refresh" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView 
        style={dynamicStyles.teamList}
        refreshControl={<RefreshControl refreshing={teamLoading} onRefresh={() => {
          loadUsersByStatus();
          loadTeamStatus();
        }} />}
        showsVerticalScrollIndicator={false}
      >
      {/* Modern Teams Section */}
      {teamStatusList && Array.isArray(teamStatusList) && teamStatusList.length > 0 && (
        <View style={[dynamicStyles.modernSectionContainer, { backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 16 }]}>
          <View style={dynamicStyles.modernSectionHeader}>
            <View style={dynamicStyles.modernSectionTitleContainer}>
              <View style={[dynamicStyles.modernSectionIcon, { backgroundColor: colors.warning + '15' }]}>
                <Ionicons name="business" size={20} color={colors.warning} />
              </View>
              <Text style={[dynamicStyles.modernSectionTitle, { color: colors.text }]}>Teams nach Bezirken</Text>
            </View>
            <View style={[dynamicStyles.modernSectionBadge, { backgroundColor: colors.warning }]}>
              <Text style={dynamicStyles.modernSectionBadgeText}>{teamStatusList.length}</Text>
            </View>
          </View>
          
          <View style={dynamicStyles.modernTeamsGrid}>
            {teamStatusList.map((team) => (
              <TouchableOpacity
                key={team.id}
                style={[dynamicStyles.modernTeamCard, { backgroundColor: colors.background }]}
                activeOpacity={0.8}
              >
                <View style={dynamicStyles.modernTeamCardHeader}>
                  <View style={[dynamicStyles.modernTeamStatusIndicator, { backgroundColor: getTeamStatusColor(team.status) }]} />
                  <Text style={[dynamicStyles.modernTeamCardTitle, { color: colors.text }]}>{team.name}</Text>
                </View>
                
                <Text style={[dynamicStyles.modernTeamCardDistrict, { color: colors.textSecondary }]}>
                  📍 {team.district}
                </Text>
                
                <View style={dynamicStyles.modernTeamCardStats}>
                  <View style={dynamicStyles.modernTeamStat}>
                    <Ionicons name="people" size={16} color={colors.primary} />
                    <Text style={[dynamicStyles.modernTeamStatText, { color: colors.text }]}>
                      {team.member_count} Mitglieder
                    </Text>
                  </View>
                  <View style={[dynamicStyles.modernTeamStatusBadge, { backgroundColor: getTeamStatusColor(team.status) + '20' }]}>
                    <Text style={[dynamicStyles.modernTeamStatusText, { color: getTeamStatusColor(team.status) }]}>
                      {getTeamStatusIcon(team.status)} {team.status}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
        
      {/* Modern Status Groups */}
      {usersByStatus && Object.entries(usersByStatus).map(([status, users]) => (
        <View key={status} style={[dynamicStyles.modernStatusGroup, { backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 16 }]}>
          <View style={dynamicStyles.modernStatusHeader}>
            <View style={dynamicStyles.modernStatusTitleContainer}>
              <View style={[dynamicStyles.modernStatusIndicator, { backgroundColor: getStatusColor(status) }]} />
              <Text style={[dynamicStyles.modernStatusTitle, { color: colors.text }]}>{status}</Text>
            </View>
            <View style={[dynamicStyles.modernStatusBadge, { backgroundColor: getStatusColor(status) }]}>
              <Text style={dynamicStyles.modernStatusBadgeText}>{users.length}</Text>
            </View>
          </View>
          
          <View style={dynamicStyles.modernUsersGrid}>
            {users && Array.isArray(users) && users.map((officer) => (
              <TouchableOpacity 
                key={officer.id} 
                style={[
                  dynamicStyles.modernUserCard, 
                  { backgroundColor: colors.background }
                ]}
                onPress={() => {
                  Alert.alert(
                    '👤 ' + officer.username,
                    `Abteilung: ${officer.department || 'Allgemein'}\nRang: ${officer.rank || 'Beamter'}\nStatus: ${officer.status || 'Im Dienst'}\nDienstnummer: ${officer.service_number || 'N/A'}`,
                    [{ text: 'OK' }]
                  );
                }}
                activeOpacity={0.8}
              >
                {/* Modern User Card Content */}
                <View style={dynamicStyles.modernUserCardHeader}>
                  <View style={dynamicStyles.modernUserAvatar}>
                    {officer.photo ? (
                      <Image 
                        source={{ uri: officer.photo }} 
                        style={dynamicStyles.modernUserAvatarImage}
                        onError={(e) => console.log('❌ Image load error:', e.nativeEvent.error)}
                      />
                    ) : (
                      <View style={[dynamicStyles.modernUserAvatarPlaceholder, { backgroundColor: colors.primary }]}>
                        <Text style={[dynamicStyles.modernUserAvatarText, { color: '#FFFFFF' }]}>
                          {(officer.username || 'U')[0].toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={[dynamicStyles.modernUserStatusDot, { backgroundColor: getStatusColor(officer.status) }]} />
                  </View>
                  
                  <View style={dynamicStyles.modernUserInfo}>
                    <Text style={[dynamicStyles.modernUserName, { color: colors.text }]}>{officer.username}</Text>
                    <Text style={[dynamicStyles.modernUserRole, { color: colors.textSecondary }]}>
                      {officer.rank || 'Beamter'} • {officer.department || 'Allgemein'}
                    </Text>
                  </View>
                </View>
                
                <View style={dynamicStyles.modernUserDetails}>
                  <View style={dynamicStyles.modernUserDetailRow}>
                    <Ionicons name="id-card" size={14} color={colors.textMuted} />
                    <Text style={[dynamicStyles.modernUserDetailText, { color: colors.textMuted }]}>
                      {officer.service_number || 'N/A'}
                    </Text>
                  </View>
                  
                  {officer.patrol_team && (
                    <View style={dynamicStyles.modernUserDetailRow}>
                      <Ionicons name="people" size={14} color={colors.secondary} />
                      <Text style={[dynamicStyles.modernUserDetailText, { color: colors.secondary }]}>
                        {officer.patrol_team}
                      </Text>
                    </View>
                  )}
                  
                  {officer.assigned_district && (
                    <View style={dynamicStyles.modernUserDetailRow}>
                      <Ionicons name="location" size={14} color={colors.warning} />
                      <Text style={[dynamicStyles.modernUserDetailText, { color: colors.warning }]}>
                        {officer.assigned_district}
                      </Text>
                    </View>
                  )}
                  
                  {officer.is_online && (
                    <View style={dynamicStyles.modernUserDetailRow}>
                      <Ionicons name="wifi" size={14} color={colors.success} />
                      <Text style={[dynamicStyles.modernUserDetailText, { color: colors.success }]}>
                        {officer.online_status || 'Online'}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Modern Action Buttons */}
                {user?.role === 'admin' && (
                  <View style={dynamicStyles.modernUserActions}>
                    <TouchableOpacity 
                      style={[dynamicStyles.modernActionBtn, { backgroundColor: colors.primary }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        setProfileData({
                          username: officer.username,
                          phone: officer.phone || '',
                          service_number: officer.service_number || '',
                          rank: officer.rank || '',
                          department: officer.department || ''
                        });
                        setUserStatus(officer.status || 'Im Dienst');
                        setEditingUser(officer);
                        setShowProfileModal(true);
                      }}
                    >
                      <Ionicons name="create" size={16} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity 
                      style={[dynamicStyles.modernActionBtn, { backgroundColor: colors.error }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        Alert.alert(
                          '🗑️ Benutzer löschen',
                          `Möchten Sie ${officer.username} wirklich löschen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Löschen', 
                              style: 'destructive',
                              onPress: () => {
                                const userId = officer.id || officer._id || officer.user_id;
                                if (userId) {
                                  deleteUser(userId, officer.username);
                                } else {
                                  Alert.alert('❌ Fehler', 'Benutzer-ID nicht gefunden');
                                }
                              }
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="trash" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        ))}
        
        {Object.keys(usersByStatus).length === 0 && !teamLoading && (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="people-outline" size={64} color={colors.textMuted} style={dynamicStyles.emptyIcon} />
            <Text style={dynamicStyles.emptyText}>Keine Teammitglieder gefunden</Text>
            <Text style={dynamicStyles.emptySubtext}>Team wird geladen oder Server nicht erreichbar</Text>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </ScrollView>
  );

  const renderBerichteScreen = () => (
    <View style={dynamicStyles.content}>
      <View style={dynamicStyles.screenHeader}>
        <Text style={dynamicStyles.screenTitle}>📊 Berichte & Archiv</Text>
        <View style={dynamicStyles.headerActions}>
          <TouchableOpacity 
            style={dynamicStyles.addButton}
            onPress={createNewReport}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => loadReports()}>
            <Ionicons name="refresh" size={24} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView 
        style={dynamicStyles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadReports()} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Professional Quick Action Card */}
        <View style={[dynamicStyles.card, dynamicStyles.professionalCard]}>
          <View style={dynamicStyles.professionalHeader}>
            <View style={dynamicStyles.professionalIconContainer}>
              <Ionicons name="document" size={32} color={colors.primary} />
            </View>
            <View style={dynamicStyles.professionalTitleContainer}>
              <Text style={dynamicStyles.professionalTitle}>📝 Neuen Bericht erstellen</Text>
              <Text style={dynamicStyles.professionalSubtitle}>Tagesberichte und Schichtprotokoll</Text>
            </View>
          </View>
          
          <TouchableOpacity 
            style={[dynamicStyles.professionalActionButton, { backgroundColor: colors.primary }]}
            onPress={createNewReport}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle" size={24} color="#FFFFFF" />
            <Text style={dynamicStyles.professionalActionText}>Bericht schreiben</Text>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Berichte Statistiken */}
        <View style={dynamicStyles.card}>
          <View style={dynamicStyles.cardHeader}>
            <Ionicons name="bar-chart" size={24} color={colors.primary} />
            <Text style={dynamicStyles.cardTitle}>Übersicht</Text>
          </View>
          
          <View style={dynamicStyles.statsContainer}>
            <View style={dynamicStyles.statCard}>
              <View style={[dynamicStyles.statIcon, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="document-text" size={20} color="#2563EB" />
              </View>
              <Text style={dynamicStyles.statNumber}>{reports.length}</Text>
              <Text style={dynamicStyles.statLabel}>Gesamt{'\n'}Berichte</Text>
            </View>
            
            <View style={dynamicStyles.statCard}>
              <View style={[dynamicStyles.statIcon, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="create" size={20} color="#D97706" />
              </View>
              <Text style={dynamicStyles.statNumber}>
                {reports.filter(r => r.status === 'draft').length}
              </Text>
              <Text style={dynamicStyles.statLabel}>Entwürfe</Text>
            </View>
            
            <View style={dynamicStyles.statCard}>
              <View style={[dynamicStyles.statIcon, { backgroundColor: '#D1FAE5' }]}>
                <Ionicons name="checkmark-done" size={20} color="#059669" />
              </View>
              <Text style={dynamicStyles.statNumber}>
                {reports.filter(r => r.status === 'submitted').length}
              </Text>
              <Text style={dynamicStyles.statLabel}>Fertig</Text>
            </View>
          </View>
        </View>

        {/* Alle Berichte */}
        <View style={dynamicStyles.card}>
          <View style={dynamicStyles.cardHeader}>
            <Ionicons name="folder-open" size={24} color={colors.primary} />
            <Text style={dynamicStyles.cardTitle}>Alle Berichte</Text>
            <TouchableOpacity onPress={createNewReport}>
              <Ionicons name="add-circle" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>
          
          {loading ? (
            <View style={dynamicStyles.emptyState}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={dynamicStyles.emptyText}>Lade Berichte...</Text>
            </View>
          ) : reports.length === 0 ? (
            <View style={dynamicStyles.emptyState}>
              <Ionicons name="document-outline" size={64} color={colors.textMuted} style={dynamicStyles.emptyIcon} />
              <Text style={dynamicStyles.emptyText}>Noch keine Berichte vorhanden</Text>
              <Text style={dynamicStyles.emptySubtext}>
                Schreiben Sie Ihren ersten Bericht
              </Text>
              <TouchableOpacity 
                style={dynamicStyles.actionButton}
                onPress={createNewReport}
              >
                <Ionicons name="create" size={20} color="#FFFFFF" />
                <Text style={dynamicStyles.actionText}>Ersten Bericht schreiben</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={[dynamicStyles.emptySubtext, { marginBottom: 12, textAlign: 'center' }]}>
                📋 {reports.length} Bericht{reports.length !== 1 ? 'e' : ''} gefunden
              </Text>
              
              {reports.map((report, index) => (
                <TouchableOpacity 
                  key={report.id || index} 
                  style={[dynamicStyles.incidentCard, 
                    { 
                      borderLeftColor: report.status === 'draft' ? colors.warning : 
                                      report.status === 'submitted' ? colors.success : colors.primary,
                      backgroundColor: report.status === 'draft' ? colors.warning + '10' : colors.surface
                    }
                  ]}
                  onPress={() => editReport(report)}
                >
                  <View style={[dynamicStyles.incidentIcon, 
                    { backgroundColor: (report.status === 'draft' ? colors.warning : colors.primary) + '20' }
                  ]}>
                    <Ionicons 
                      name={report.status === 'draft' ? 'create' : 'document-text'} 
                      size={24} 
                      color={report.status === 'draft' ? colors.warning : colors.primary} 
                    />
                  </View>
                  <View style={dynamicStyles.incidentContent}>
                    <Text style={dynamicStyles.incidentTitle}>
                      📄 {report.title || 'Unbenannter Bericht'}
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      👤 Von: {report.author_name || 'Unbekannt'}
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      📅 Schichtdatum: {report.shift_date ? 
                        new Date(report.shift_date).toLocaleDateString('de-DE') : 
                        'Nicht angegeben'
                      }
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      🕒 Erstellt: {report.created_at ? 
                        new Date(report.created_at).toLocaleString('de-DE') : 
                        'Unbekannt'
                      }
                    </Text>
                    <Text style={[
                      dynamicStyles.incidentStatus,
                      { 
                        color: report.status === 'draft' ? colors.warning : 
                               report.status === 'submitted' ? colors.success : colors.primary 
                      }
                    ]}>
                      📊 Status: {report.status === 'draft' ? '📝 Entwurf' : 
                                  report.status === 'submitted' ? '✅ Abgegeben' : 
                                  report.status === 'reviewed' ? '👁️ Geprüft' :
                                  '❓ ' + (report.status || 'Unbekannt')}
                    </Text>
                    {report.last_edited_by_name && (
                      <Text style={[dynamicStyles.incidentTime, { color: colors.textMuted, fontSize: 12 }]}>
                        ✏️ Zuletzt bearbeitet von: {report.last_edited_by_name}
                      </Text>
                    )}
                  </View>
                  <View style={dynamicStyles.reportActions}>
                    <TouchableOpacity 
                      style={[dynamicStyles.editButton, { backgroundColor: colors.primary, marginRight: 4 }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        viewReportDetails(report);
                      }}
                    >
                      <Ionicons name="eye" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[dynamicStyles.editButton, { marginRight: 4 }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        editReport(report);
                      }}
                    >
                      <Ionicons name="create" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={dynamicStyles.deleteReportButton}
                      onPress={async (e) => {
                        e.stopPropagation();
                        try {
                          const config = token ? {
                            headers: { Authorization: `Bearer ${token}` }
                          } : {};
                          
                          await axios.delete(`${API_URL}/api/reports/${report.id}`, config);
                          if (typeof loadReports === 'function') {
                            await loadReports(); // Liste neu laden
                          }
                          
                        } catch (error) {
                          console.error('Fehler beim Löschen des Berichts:', error);
                        }
                      }}
                    >
                      <Ionicons name="trash" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );

  // Schichtverwaltung Screen  
  const renderShiftManagementScreen = () => (
    <View style={dynamicStyles.content}>
      <View style={dynamicStyles.screenHeader}>
        <Text style={dynamicStyles.screenTitle}>⏰ Schichtverwaltung</Text>
        <View style={dynamicStyles.headerActions}>
          <TouchableOpacity onPress={() => loadData()}>
            <Ionicons name="refresh" size={24} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* ✅ MEIN BEZIRK - VON ÜBERSICHT HIERHER VERSCHOBEN */}
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <TouchableOpacity 
            style={[dynamicStyles.card, {
              minHeight: 100,
              backgroundColor: (profileData.assigned_district || user?.assigned_district) ? colors.surface : colors.warning + '10',
              marginBottom: 16
            }]}
            onPress={() => {
              console.log('🗺️ Mein Bezirk clicked in Schichtverwaltung');
              console.log('📊 DEBUG - profileData:', profileData);
              console.log('📊 DEBUG - user:', user);
              console.log('📊 DEBUG - profileData.assigned_district:', profileData.assigned_district);
              console.log('📊 DEBUG - user.assigned_district:', user?.assigned_district);
              
              setShowDistrictDetailModal(true);
            }}
            activeOpacity={0.8}
          >
            <View style={dynamicStyles.cardHeader}>
              <Ionicons name="location" size={24} color={colors.primary} />
              <Text style={dynamicStyles.cardTitle}>🗺️ Mein Arbeitsbezirk</Text>
              <View style={dynamicStyles.cardHeaderRight}>
                <View style={[dynamicStyles.statusBadge, { 
                  backgroundColor: (profileData.assigned_district || user?.assigned_district) ? colors.success + '20' : colors.warning + '20', 
                  borderColor: (profileData.assigned_district || user?.assigned_district) ? colors.success : colors.warning 
                }]}>
                  <Text style={[dynamicStyles.statusBadgeText, { 
                    color: (profileData.assigned_district || user?.assigned_district) ? colors.success : colors.warning 
                  }]}>
                    {/* ✅ FIX: Nur anzeigen wenn tatsächlich zugewiesen */}
                    {(profileData.assigned_district || user?.assigned_district || user?.district) ? 
                      (profileData.assigned_district || user?.assigned_district || user?.district) : 
                      null
                    }
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </View>
            </View>
            
            <View style={dynamicStyles.summaryRow}>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { 
                  color: (profileData.assigned_district || user?.assigned_district) ? colors.primary : colors.warning, 
                  fontSize: 14 
                }]}>
                  {/* ✅ Nur anzeigen wenn zugewiesen */}
                  {(profileData.assigned_district || user?.assigned_district || user?.district) ? 
                    (profileData.assigned_district || user?.assigned_district || user?.district) : 
                    null
                  }
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Bezirk</Text>
              </View>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { color: colors.textSecondary, fontSize: 14 }]}>
                  {user?.district_area || user?.department || 'Standard-Bereich'}
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Arbeitsgebiet</Text>
              </View>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { color: colors.primary, fontSize: 12 }]}>
                  Antippen für Details
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Info</Text>
              </View>
            </View>
            
            {/* Status-Indikator */}
            <View style={{
              marginTop: 12,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: colors.border + '40',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Ionicons 
                name={(profileData.assigned_district || user?.assigned_district) ? "checkmark-circle" : "warning"} 
                size={16} 
                color={(profileData.assigned_district || user?.assigned_district) ? colors.success : colors.warning}
              />
              <Text style={{
                fontSize: 12,
                color: colors.textMuted,
                marginLeft: 6,
                fontWeight: '500'
              }}>
                {(profileData.assigned_district || user?.assigned_district) ? 
                  'Bezirk zugewiesen - bereit für Schicht' :
                  'Bezirks-Zuordnung erforderlich'
                }
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* ✅ NEU: MEIN TEAM - ÄHNLICH WIE BEZIRK */}
        <View style={{ paddingHorizontal: 16 }}>
          <TouchableOpacity 
            style={[dynamicStyles.card, {
              minHeight: 100,
              backgroundColor: (profileData.patrol_team || user?.patrol_team) ? colors.surface : colors.warning + '10',
              marginBottom: 16
            }]}
            onPress={() => {
              console.log('👥 Mein Team clicked in Schichtverwaltung');
              console.log('📊 DEBUG - profileData.patrol_team:', profileData.patrol_team);
              console.log('📊 DEBUG - user.patrol_team:', user?.patrol_team);
              
              // ✅ FIX: Team-Modal anzeigen statt Alert
              setShowTeamDetailModal(true);
            }}
            activeOpacity={0.8}
          >
            <View style={dynamicStyles.cardHeader}>
              <Ionicons name="people" size={24} color={colors.primary} />
              <Text style={dynamicStyles.cardTitle}>👥 Mein Team</Text>
              <View style={dynamicStyles.cardHeaderRight}>
                <View style={[dynamicStyles.statusBadge, { 
                  backgroundColor: (profileData.patrol_team || user?.patrol_team) ? colors.success + '20' : colors.warning + '20', 
                  borderColor: (profileData.patrol_team || user?.patrol_team) ? colors.success : colors.warning 
                }]}>
                  <Text style={[dynamicStyles.statusBadgeText, { 
                    color: (profileData.patrol_team || user?.patrol_team) ? colors.success : colors.warning 
                  }]}>
                    {(profileData.patrol_team || user?.patrol_team || user?.team) ? 
                      (profileData.patrol_team || user?.patrol_team || user?.team) : 
                      null
                    }
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </View>
            </View>
            
            <View style={dynamicStyles.summaryRow}>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { 
                  color: (profileData.patrol_team || user?.patrol_team) ? colors.primary : colors.warning, 
                  fontSize: 14 
                }]}>
                  {(profileData.patrol_team || user?.patrol_team || user?.team) ? 
                    (profileData.patrol_team || user?.patrol_team || user?.team) : 
                    null
                  }
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Team</Text>
              </View>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { color: colors.textSecondary, fontSize: 14 }]}>
                  {user?.team_role || 'Teammitglied'}
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Rolle</Text>
              </View>
              <View style={dynamicStyles.summaryItem}>
                <Text style={[dynamicStyles.summaryNumber, { color: colors.primary, fontSize: 12 }]}>
                  Antippen für Details
                </Text>
                <Text style={dynamicStyles.summaryLabel}>Info</Text>
              </View>
            </View>
            
            {/* Status-Indikator */}
            <View style={{
              marginTop: 12,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: colors.border + '40',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Ionicons 
                name={(profileData.patrol_team || user?.patrol_team) ? "checkmark-circle" : "warning"} 
                size={16} 
                color={(profileData.patrol_team || user?.patrol_team) ? colors.success : colors.warning}
              />
              <Text style={{
                fontSize: 12,
                color: colors.textMuted,
                marginLeft: 6,
                fontWeight: '500'
              }}>
                {(profileData.patrol_team || user?.patrol_team) ? 
                  'Team zugewiesen - einsatzbereit' :
                  'Team-Zuordnung erforderlich'
                }
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* ✅ NEU: MEINE URLAUBSANTRÄGE - Status und Verwaltung */}
      
        {/* ✅ NEU: MEINE KRANKMELDUNGEN - Status und Verwaltung */}
        

        {/* Original ShiftManagementComponent */}
        <View style={{ flex: 1 }}>
          <ShiftManagementComponent 
            user={user}
            token={token}
            API_URL={API_URL}
            colors={colors}
            isDarkMode={isDarkMode}
            isSmallScreen={isSmallScreen}
            isMediumScreen={isMediumScreen}
          />
        </View>
      </ScrollView>
    </View>
  );

  const renderDatabaseScreen = () => (
    <View style={dynamicStyles.content}>
      <View style={dynamicStyles.header}>
        <View style={dynamicStyles.modernHeaderContainer}>
          <View style={dynamicStyles.headerIconContainer}>
            <Ionicons name="people-circle" size={32} color={colors.primary} />
          </View>
          <View style={dynamicStyles.headerTextContainer}>
            <Text style={dynamicStyles.modernTitle}>Personendatenbank</Text>
            <Text style={dynamicStyles.modernSubtitle}>
              🔍 Gesuchte • ⚠️ Vermisste • ✅ Erledigt
            </Text>
          </View>
          <TouchableOpacity
            style={[dynamicStyles.headerActionButton, { backgroundColor: colors.primary }]}
            onPress={createNewPerson}
          >
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Statistiken */}
      <View style={dynamicStyles.dbStatsContainer}>
        <View style={[dynamicStyles.dbStatCard, { backgroundColor: colors.warning + '20', borderColor: colors.warning }]}>
          <Text style={[dynamicStyles.dbStatNumber, { color: colors.warning }]}>{personStats.missing_persons}</Text>
          <Text style={dynamicStyles.dbStatLabel}>Vermisst</Text>
        </View>
        <View style={[dynamicStyles.dbStatCard, { backgroundColor: colors.error + '20', borderColor: colors.error }]}>
          <Text style={[dynamicStyles.dbStatNumber, { color: colors.error }]}>{personStats.wanted_persons}</Text>
          <Text style={dynamicStyles.dbStatLabel}>Gesucht</Text>
        </View>
        <View style={[dynamicStyles.dbStatCard, { backgroundColor: colors.primary + '20', borderColor: colors.primary }]}>
          <Text style={[dynamicStyles.dbStatNumber, { color: colors.primary }]}>{personStats.total_persons}</Text>
          <Text style={dynamicStyles.dbStatLabel}>Gesamt</Text>
        </View>
      </View>

      {/* Category Tabs */}
      <View style={dynamicStyles.categoryTabs}>
        <TouchableOpacity 
          style={[
            dynamicStyles.categoryTab,
            personFilter === 'all' && dynamicStyles.categoryTabActive
          ]}
          onPress={() => setPersonFilter('all')}
        >
          <Text style={[
            dynamicStyles.categoryTabText,
            personFilter === 'all' && dynamicStyles.categoryTabTextActive
          ]}>
            🌟 Alle ({personStats.total_persons})
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[
            dynamicStyles.categoryTab,
            personFilter === 'vermisst' && dynamicStyles.categoryTabActive
          ]}
          onPress={() => setPersonFilter('vermisst')}
        >
          <Text style={[
            dynamicStyles.categoryTabText,
            personFilter === 'vermisst' && dynamicStyles.categoryTabTextActive
          ]}>
            ⚠️ Vermisste ({personStats.missing_persons})
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[
            dynamicStyles.categoryTab,
            personFilter === 'gesucht' && dynamicStyles.categoryTabActive
          ]}
          onPress={() => setPersonFilter('gesucht')}
        >
          <Text style={[
            dynamicStyles.categoryTabText,
            personFilter === 'gesucht' && dynamicStyles.categoryTabTextActive
          ]}>
            🔍 Gesuchte ({personStats.wanted_persons})
          </Text>
        </TouchableOpacity>
        
        
        <TouchableOpacity 
          style={[
            dynamicStyles.categoryTab,
            personFilter === 'erledigt' && dynamicStyles.categoryTabActive
          ]}
          onPress={() => setPersonFilter('erledigt')}
        >
          <Text style={[
            dynamicStyles.categoryTabText,
            personFilter === 'erledigt' && dynamicStyles.categoryTabTextActive
          ]}>
            ✔️ Erledigt ({personStats.completed_persons || 0})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Field */}
      <View style={dynamicStyles.searchContainer}>
        <View style={dynamicStyles.searchInputContainer}>
          <Ionicons name="search" size={20} color={colors.textMuted} style={dynamicStyles.searchIcon} />
          <TextInput
            style={dynamicStyles.searchInput}
            placeholder="Person suchen..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery ? (
            <TouchableOpacity 
              onPress={() => setSearchQuery('')}
              style={dynamicStyles.clearSearchButton}
            >
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {databaseLoading ? (
          <View style={dynamicStyles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={dynamicStyles.loadingText}>Lade Personen...</Text>
          </View>
        ) : (
          <>
            {(() => {
              // Filter persons based on category and search query
              let filteredPersons = persons;
              
              // First filter by category
              if (personFilter !== 'all') {
                filteredPersons = filteredPersons.filter(person => {
                  switch (personFilter) {
                    case 'vermisst':
                      return person.status === 'vermisst';
                    case 'gesucht':
                      return person.status === 'gesucht';
                    case 'erledigt':
                      return person.status === 'erledigt';
                    default:
                      return true;
                  }
                });
              }
              
              // Then filter by search query
              if (searchQuery.trim()) {
                filteredPersons = filteredPersons.filter(person => {
                  const fullName = `${person.first_name} ${person.last_name}`.toLowerCase();
                  const query = searchQuery.toLowerCase().trim();
                  return fullName.includes(query) || 
                         person.first_name.toLowerCase().includes(query) ||
                         person.last_name.toLowerCase().includes(query) ||
                         (person.case_number && person.case_number.toLowerCase().includes(query));
                });
              }

              return filteredPersons.length === 0 ? (
                <View style={dynamicStyles.emptyState}>
                  <Ionicons name={searchQuery ? "search-outline" : "people-outline"} size={64} color={colors.textMuted} />
                  <Text style={dynamicStyles.emptyStateText}>
                    {searchQuery 
                      ? `Keine Personen gefunden für "${searchQuery}"` 
                      : personFilter !== 'all'
                        ? `Keine ${personFilter === 'vermisst' ? 'vermissten' : personFilter === 'gesucht' ? 'gesuchten' : 'erledigten'} Personen`
                        : "Keine Personen in der Datenbank"
                    }
                  </Text>
                  <Text style={dynamicStyles.emptyStateSubtext}>
                    {searchQuery 
                      ? "Versuchen Sie eine andere Suchanfrage"
                      : personFilter !== 'all'
                        ? "Wählen Sie eine andere Kategorie oder fügen Sie neue Personen hinzu"
                        : "Fügen Sie neue Personen hinzu, um sie zu verwalten"
                    }
                  </Text>
                </View>
              ) : (
                filteredPersons.map((person) => (
                <TouchableOpacity
                  key={person.id}
                  style={[
                    dynamicStyles.personCard,
                    {
                      borderLeftColor: person.status === 'vermisst' ? colors.warning :
                                     person.status === 'gesucht' ? colors.error :
                                    colors.primary
                    }
                  ]}
                  onPress={() => {
                    setSelectedPerson(person);
                    setShowPersonDetailModal(true);
                  }}
                >
                  <View style={dynamicStyles.personInfo}>
                    <Text style={dynamicStyles.personName}>
                      👤 {person.first_name} {person.last_name}
                    </Text>
                    <Text style={dynamicStyles.personDetails}>
                      🏠 {person.address || 'Keine Adresse'}
                      {person.age && ` • 🎂 ${person.age} Jahre`}
                    </Text>
                    <Text style={[
                      dynamicStyles.personStatus,
                      {
                        color: person.status === 'vermisst' ? colors.warning :
                               person.status === 'gesucht' ? colors.error :
                               person.status === 'gefunden' ? colors.success : colors.primary
                      }
                    ]}>
                      📊 Status: {person.status === 'vermisst' ? '⚠️ Vermisst' :
                                  person.status === 'gesucht' ? '🚨 Gesucht' :
                               
                                  '📋 ' + (person.status || 'Unbekannt')}
                    </Text>
                    {person.case_number && (
                      <Text style={dynamicStyles.personCase}>
                        🆔 Fall: #{person.case_number}
                      </Text>
                    )}
                  </View>
                  {user?.role === 'admin' && (
                    <View style={dynamicStyles.personActions}>
                      <TouchableOpacity
                        style={dynamicStyles.editButton}
                        onPress={(e) => {
                          e.stopPropagation();
                          editPerson(person);
                        }}
                      >
                        <Ionicons name="create" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={dynamicStyles.deletePersonButton}
                        onPress={(e) => {
                          e.stopPropagation();
                          Alert.alert(
                            '🗑️ Person archivieren',
                            `${person.first_name} ${person.last_name} wirklich archivieren?`,
                            [
                              { text: 'Abbrechen', style: 'cancel' },
                              { 
                                text: 'Ja, ARCHIVIEREN', 
                                style: 'destructive',
                                onPress: () => deletePerson(person.id, `${person.first_name} ${person.last_name}`)
                              }
                            ]
                          );
                        }}
                      >
                        <Ionicons name="archive" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
                ))
              );
            })()}
          </>
        )}
        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );

  const renderIncidentsDetailScreen = () => (
    <View style={dynamicStyles.content}>
      <View style={dynamicStyles.modalHeader}>
        <TouchableOpacity onPress={() => setShowIncidentsScreen(false)}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={dynamicStyles.modalTitle}>🚨 Vorfälle-Verwaltung</Text>
        <TouchableOpacity onPress={() => {
          loadAllIncidents();
        }}>
          <Ionicons name="refresh" size={24} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {incidentsLoading ? (
          <View style={dynamicStyles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={dynamicStyles.loadingText}>Lade alle Vorfälle...</Text>
          </View>
        ) : (
          <>
            {incidents.length === 0 ? (
              <View style={dynamicStyles.emptyState}>
                <Ionicons name="checkmark-circle-outline" size={64} color={colors.success} />
                <Text style={dynamicStyles.emptyStateText}>Keine aktuellen Vorfälle</Text>
                <Text style={dynamicStyles.emptyStateSubtext}>
                  Alle Vorfälle sind bearbeitet oder es gibt keine neuen Meldungen
                </Text>
              </View>
            ) : (
              incidents.map((incident) => (
                <TouchableOpacity 
                  key={incident.id}
                  style={[
                    dynamicStyles.incidentDetailCard,
                    {
                      borderLeftColor: incident.priority === 'high' ? colors.error :
                                     incident.priority === 'medium' ? colors.warning :
                                     colors.success
                    }
                  ]}
                  onPress={() => {
                    setSelectedIncident(incident);
                    setShowIncidentDetailModal(true);
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[
                    dynamicStyles.incidentIcon, 
                    { backgroundColor: (incident.priority === 'high' ? colors.error :
                                      incident.priority === 'medium' ? colors.warning :
                                      colors.success) + '20' }
                  ]}>
                    <Ionicons 
                      name={incident.priority === 'high' ? "alert-circle" : 
                            incident.priority === 'medium' ? "warning" : "information-circle"} 
                      size={28} 
                      color={incident.priority === 'high' ? colors.error :
                             incident.priority === 'medium' ? colors.warning :
                             colors.success} 
                    />
                  </View>
                  
                  <View style={dynamicStyles.incidentContent}>
                    <Text style={dynamicStyles.incidentDetailTitle}>{incident.title}</Text>
                    <Text style={dynamicStyles.incidentDescription} numberOfLines={2}>
                      {incident.description}
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      🕒 {new Date(incident.created_at).toLocaleString('de-DE')}
                    </Text>
                    <Text style={dynamicStyles.incidentLocation}>
                      📍 {incident.address}
                    </Text>
                    <View style={dynamicStyles.incidentStatusRow}>
                      <Text style={[
                        dynamicStyles.incidentStatusBadge,
                        { 
                          backgroundColor: incident.status === 'open' ? colors.error + '20' : 
                                         incident.status === 'in_progress' ? colors.warning + '20' : 
                                         colors.success + '20',
                          color: incident.status === 'open' ? colors.error : 
                                incident.status === 'in_progress' ? colors.warning : 
                                colors.success,
                          borderColor: incident.status === 'open' ? colors.error : 
                                      incident.status === 'in_progress' ? colors.warning : 
                                      colors.success
                        }
                      ]}>
                        {incident.status === 'open' ? '🔴 Offen' : 
                         incident.status === 'in_progress' ? '🟡 In Bearbeitung' : 
                         '🟢 Abgeschlossen'}
                      </Text>
                      <Text style={[
                        dynamicStyles.incidentPriorityBadge,
                        {
                          backgroundColor: incident.priority === 'high' ? colors.error + '15' :
                                         incident.priority === 'medium' ? colors.warning + '15' :
                                         colors.success + '15',
                          color: incident.priority === 'high' ? colors.error :
                                incident.priority === 'medium' ? colors.warning :
                                colors.success
                        }
                      ]}>
                        {incident.priority === 'high' ? '🔴 HOCH' : 
                         incident.priority === 'medium' ? '🟡 MITTEL' : 
                         '🟢 NIEDRIG'}
                      </Text>
                    </View>
                  </View>
                  
                  {/* Incident Action Buttons */}
                  <View style={dynamicStyles.incidentActions}>
                    {/* Karten/Auge-Button komplett entfernt */}
                    <TouchableOpacity
                      style={[dynamicStyles.incidentActionBtn, { backgroundColor: colors.success }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        Alert.alert(
                          '✅ Vorfall abschließen',
                          `"${incident.title}" abschließen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ja, ABSCHLIESSEN', 
                              onPress: () => completeIncident(incident.id, incident.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                    {user?.role === 'admin' && (
                      <TouchableOpacity
                        style={[dynamicStyles.incidentActionBtn, { backgroundColor: colors.error }]}
                        onPress={(e) => {
                          e.stopPropagation();
                          Alert.alert(
                            '🗑️ Vorfall löschen',
                            `"${incident.title}" wirklich löschen?`,
                            [
                              { text: 'Abbrechen', style: 'cancel' },
                              { 
                                text: 'Ja, LÖSCHEN', 
                                style: 'destructive',
                                onPress: () => deleteIncident(incident.id, incident.title)
                              }
                            ]
                          );
                        }}
                      >
                        <Ionicons name="trash" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              ))
            )}
          </>
        )}
        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );

  const renderContent = () => {
    // Show incidents detail screen if requested
    if (showIncidentsScreen) {
      return renderIncidentsDetailScreen();
    }

    switch (activeTab) {
      case 'home': return renderHomeScreen();
      case 'messages': return renderChatScreen();
      case 'report': return (
        <View style={dynamicStyles.modernScreen}>
          {/* MODERNER SCREEN HEADER */}
          <View style={dynamicStyles.modernScreenHeader}>
            <View style={dynamicStyles.modernScreenHeaderIcon}>
              <Ionicons name="alert-circle" size={32} color={colors.error} />
            </View>
            <View style={dynamicStyles.modernScreenHeaderText}>
              <Text style={dynamicStyles.modernScreenTitle}>Vorfall Melden</Text>
            </View>
            <TouchableOpacity 
              style={[dynamicStyles.modernScreenAction, { backgroundColor: colors.primary }]}
              onPress={() => {
                Alert.alert('ℹ️ Hilfe', 'Füllen Sie alle Felder aus und senden Sie den Vorfall ab. Ihr GPS-Standort wird automatisch erfasst.');
              }}
            >
              <Ionicons name="help-circle" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView 
            style={dynamicStyles.modernContent}
            contentContainerStyle={dynamicStyles.modernContentContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* MODERNE FORM CARDS */}
            <View style={dynamicStyles.modernFormCard}>
              <View style={dynamicStyles.modernFormHeader}>
                <View style={dynamicStyles.modernFormIcon}>
                  <Ionicons name="alert-circle" size={28} color={colors.error} />
                </View>
                <View>
                  <Text style={dynamicStyles.modernFormTitle}>Vorfall Details</Text>
                  <Text style={dynamicStyles.modernFormSubtitle}>Grundinformationen erfassen</Text>
                </View>
              </View>
              
              <View style={dynamicStyles.modernInputGroup}>
                <Text style={dynamicStyles.modernInputLabel}>
                  Vorfall-Titel *
                </Text>
                <View style={dynamicStyles.modernInputContainer}>
                  <Ionicons name="document-text" size={20} color={colors.primary} style={dynamicStyles.modernInputIcon} />
                  <TextInput
                    style={dynamicStyles.modernInput}
                    value={incidentFormData.title}
                    onChangeText={(text) => setIncidentFormData(prev => ({ ...prev, title: text }))}
                    placeholder="Kurze Beschreibung des Vorfalls"
                    placeholderTextColor={colors.textMuted}
                    maxLength={100}
                  />
                </View>
                <Text style={dynamicStyles.modernInputHint}>
                  {incidentFormData.title.length}/100 Zeichen
                </Text>
              </View>

              <View style={dynamicStyles.modernInputGroup}>
                <Text style={dynamicStyles.modernInputLabel}>
                  Beschreibung *
                </Text>
                <View style={[dynamicStyles.modernInputContainer, dynamicStyles.modernTextAreaContainer]}>
                  <Ionicons name="chatbubble-ellipses" size={20} color={colors.primary} style={dynamicStyles.modernInputIcon} />
                  <TextInput
                    style={[dynamicStyles.modernInput, dynamicStyles.modernTextArea]}
                    value={incidentFormData.description}
                    onChangeText={(text) => setIncidentFormData(prev => ({ ...prev, description: text }))}
                    placeholder="Detaillierte Beschreibung des Vorfalls..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    numberOfLines={4}
                    maxLength={500}
                  />
                </View>
                <Text style={dynamicStyles.modernInputHint}>
                  {incidentFormData.description.length}/500 Zeichen
                </Text>
              </View>
            </View>

            <View style={dynamicStyles.modernFormCard}>
              <View style={dynamicStyles.modernFormHeader}>
                <View style={dynamicStyles.modernFormIcon}>
                  <Ionicons name="location" size={28} color={colors.accent} />
                </View>
                <View>
                  <Text style={dynamicStyles.modernFormTitle}>Standort & Priorität</Text>
                  <Text style={dynamicStyles.modernFormSubtitle}>Ort und Dringlichkeit festlegen</Text>
                </View>
              </View>
              
              <View style={dynamicStyles.modernInputGroup}>
                <Text style={dynamicStyles.modernInputLabel}>
                  Standort *
                </Text>
                <View style={dynamicStyles.modernLocationContainer}>
                  <View style={[dynamicStyles.modernInputContainer, { flex: 1, marginRight: 12 }]}>
                    <Ionicons name="location" size={20} color={colors.primary} style={dynamicStyles.modernInputIcon} />
                    <TextInput
                      style={dynamicStyles.modernInput}
                      value={incidentFormData.location}
                      onChangeText={(text) => setIncidentFormData(prev => ({ ...prev, location: text }))}
                      placeholder="Adresse oder Ort des Vorfalls"
                      placeholderTextColor={colors.textMuted}
                      maxLength={200}
                    />
                  </View>
                  <TouchableOpacity 
                    style={dynamicStyles.gpsButton}
                    onPress={useCurrentLocationForIncident}
                  >
                    <Ionicons name="location" size={20} color="#FFFFFF" />
                    <Text style={dynamicStyles.gpsButtonText}>GPS</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>
                  ⚠️ Priorität
                </Text>
                <View style={dynamicStyles.priorityContainer}>
                  {[
                    { value: 'low', label: '🟢 Niedrig', color: colors.success },
                    { value: 'medium', label: '🟡 Mittel', color: colors.warning },
                    { value: 'high', label: '🔴 Hoch', color: colors.error }
                  ].map(priority => (
                    <TouchableOpacity 
                      key={priority.value}
                      style={[
                        dynamicStyles.priorityButton,
                        incidentFormData.priority === priority.value && { 
                          backgroundColor: priority.color + '20',
                          borderColor: priority.color 
                        }
                      ]}
                      onPress={() => setIncidentFormData(prev => ({ ...prev, priority: priority.value }))}
                    >
                      <Text style={[
                        dynamicStyles.priorityButtonText,
                        incidentFormData.priority === priority.value && { color: priority.color }
                      ]}>
                        {priority.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Optional Photo Upload Section */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📸 Foto (optional)</Text>
                <Text style={dynamicStyles.formHint}>Fügen Sie ein Bild hinzu, um den Vorfall zu dokumentieren</Text>
                <View style={dynamicStyles.photoUploadContainer}>
                  {incidentFormData.photo ? (
                    <TouchableOpacity 
                      style={dynamicStyles.photoPreview}
                      onPress={() => {
                        Alert.alert(
                          '📸 Foto ändern',
                          'Möchten Sie das Foto ändern oder entfernen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Entfernen', 
                              style: 'destructive',
                              onPress: () => setIncidentFormData(prev => ({ ...prev, photo: '' }))
                            },
                            { text: 'Neues Foto', onPress: pickImageForIncident }
                          ]
                        );
                      }}
                    >
                      <Image 
                        source={{ uri: incidentFormData.photo }} 
                        style={dynamicStyles.incidentPhotoPreview}
                      />
                      <View style={dynamicStyles.photoOverlay}>
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={dynamicStyles.photoUploadButtons}>
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.primary }]}
                        onPress={pickImageForIncident}
                      >
                        <Ionicons name="images" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Galerie</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.secondary }]}
                        onPress={takePhotoForIncident}
                      >
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Kamera</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>

              <TouchableOpacity 
                style={[dynamicStyles.submitButton, submittingIncident && dynamicStyles.submitButtonDisabled]}
                onPress={submitIncident}
                disabled={submittingIncident}
              >
                {submittingIncident ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="send" size={20} color="#FFFFFF" />
                    <Text style={dynamicStyles.submitButtonText}>Vorfall melden</Text>
                  </>
                )}
              </TouchableOpacity>
              
              <Text style={dynamicStyles.submitNote}>
                💡 Alle mit * markierten Felder sind Pflichtfelder.
              </Text>
            </View>
            </ScrollView>
          </View>
        );
      case 'berichte': return renderBerichteScreen();
      case 'team': return renderTeamScreen();
      case 'myteam': return renderMyTeamScreen();
      case 'database': return renderDatabaseScreen();
      case 'schichten': return renderShiftManagementScreen();
      default: return renderHomeScreen();
    }
  };

  // ✅ NEU: Personal Vacation Modal für "Meine Urlaubsanträge"
  const VacationFormModal = () => (
    <Modal
      visible={showVacationModal}
      transparent={true}
      animationType="slide"
      onRequestClose={() => setShowVacationModal(false)}
    >
      <KeyboardAvoidingView 
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={dynamicStyles.shiftModalOverlay}>
          <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
            {/* Header */}
            <View style={dynamicStyles.shiftModernModalHeader}>
              <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.primary + '20' }]}>
                <Ionicons name="calendar" size={28} color={colors.primary} />
              </View>
              <View style={dynamicStyles.shiftModernModalTitleContainer}>
                <Text style={dynamicStyles.shiftModernModalTitle}>📅 Meine Urlaubsanträge</Text>
                <Text style={dynamicStyles.shiftModernModalSubtitle}>Status und Verwaltung</Text>
              </View>
              <TouchableOpacity
                style={dynamicStyles.shiftModernModalCloseButton}
                onPress={() => setShowVacationModal(false)}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={dynamicStyles.shiftModernModalContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Urlaubsantrag Form */}
              <View style={dynamicStyles.shiftModernFormSection}>
                <Text style={dynamicStyles.shiftModernSectionLabel}>📝 Neuen Urlaubsantrag stellen</Text>
                
                <View style={dynamicStyles.shiftFormGroup}>
                  <Text style={dynamicStyles.shiftModernInputLabel}>Von (Datum) *</Text>
                  <View style={dynamicStyles.shiftModernInputContainer}>
                    <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                    <TextInput
                      style={dynamicStyles.shiftModernInput}
                      placeholder="DD.MM.YYYY"
                      placeholderTextColor={colors.textMuted}
                      value={vacationFormData.start_date}
                      onChangeText={(text) => setVacationFormData(prev => ({ ...prev, start_date: text }))}
                    />
                  </View>
                </View>

                <View style={dynamicStyles.shiftFormGroup}>
                  <Text style={dynamicStyles.shiftModernInputLabel}>Bis (Datum) *</Text>
                  <View style={dynamicStyles.shiftModernInputContainer}>
                    <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                    <TextInput
                      style={dynamicStyles.shiftModernInput}
                      placeholder="DD.MM.YYYY"
                      placeholderTextColor={colors.textMuted}
                      value={vacationFormData.end_date}
                      onChangeText={(text) => setVacationFormData(prev => ({ ...prev, end_date: text }))}
                    />
                  </View>
                </View>

                <View style={dynamicStyles.shiftFormGroup}>
                  <Text style={dynamicStyles.shiftModernInputLabel}>Grund/Anlass *</Text>
                  <View style={dynamicStyles.shiftModernInputContainer}>
                    <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                    <TextInput
                      style={dynamicStyles.shiftModernInput}
                      placeholder="Erholungsurlaub, Familienereignis..."
                      placeholderTextColor={colors.textMuted}
                      value={vacationFormData.reason}
                      onChangeText={(text) => setVacationFormData(prev => ({ ...prev, reason: text }))}
                      multiline
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.primary }]}
                  onPress={async () => {
                    try {
                      const response = await fetch(`${API_URL}/api/vacations`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify(vacationFormData)
                      });
                      
                      if (response.ok) {
                        Alert.alert('✅ Erfolg', 'Urlaubsantrag wurde eingereicht!');
                        setVacationFormData({ 
                          user_id: '', 
                          start_date: new Date().toISOString().split('T')[0], // ✅ Aktuelles Datum setzen
                          end_date: new Date().toISOString().split('T')[0], // ✅ Aktuelles Datum setzen
                          reason: '' 
                        });
                        // ✅ FIX: Meine Urlaubsanträge neu laden nach Erstellung
                        loadMyVacations();
                      } else {
                        Alert.alert('❌ Fehler', 'Urlaubsantrag konnte nicht eingereicht werden.');
                      }
                    } catch (error) {
                      Alert.alert('❌ Fehler', 'Network error beim Einreichen.');
                    }
                  }}
                >
                  <Ionicons name="send" size={16} color="#FFFFFF" />
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 6 }]}>
                    Antrag einreichen
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Meine bestehenden Anträge - FIX: Use myVacations statt pendingVacations */}
              <View style={dynamicStyles.shiftModernFormSection}>
                <Text style={dynamicStyles.shiftModernSectionLabel}>📋 Meine Anträge</Text>
                
                {myVacations.length === 0 ? (
                  <View style={dynamicStyles.emptyStateContainer}>
                    <Ionicons name="calendar-outline" size={48} color={colors.textMuted} />
                    <Text style={dynamicStyles.emptyStateText}>
                      Keine Urlaubsanträge vorhanden
                    </Text>
                  </View>
                ) : (
                  myVacations.slice(0, 3).map(vacation => (
                    <View key={vacation.id} style={dynamicStyles.shiftModernVacationCard}>
                      <View>
                        <View style={dynamicStyles.shiftModernInputContainer}>
                          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                          <Text style={dynamicStyles.shiftModernInput}>
                            {vacation.start_date} bis {vacation.end_date}
                          </Text>
                        </View>
                        <Text style={dynamicStyles.shiftInputHint}>
                          📝 Grund: {vacation.reason}
                        </Text>
                        <Text style={[dynamicStyles.shiftInputHint, { 
                          color: vacation.status === 'approved' ? colors.success : 
                                vacation.status === 'rejected' ? colors.error : colors.warning 
                        }]}>
                          Status: {vacation.status === 'approved' ? '✅ Genehmigt' : 
                                   vacation.status === 'rejected' ? '❌ Abgelehnt' : '⏳ Ausstehend'}
                        </Text>
                        {vacation.approved_at && (
                          <Text style={[dynamicStyles.shiftInputHint, { color: colors.textMuted, marginTop: 4 }]}>
                            📅 Bearbeitet: {new Date(vacation.approved_at).toLocaleDateString('de-DE', { 
                              year: 'numeric', 
                              month: '2-digit', 
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </Text>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <StatusBar 
        barStyle="light-content" 
        backgroundColor={colors.primary} 
      />
      
      {/* MODERNER TOP HEADER */}
      <View style={dynamicStyles.modernTopHeader}>
        <View style={dynamicStyles.modernHeaderContent}>
          <View style={dynamicStyles.modernUserSection}>
            <View style={dynamicStyles.modernUserAvatar}>
              <Ionicons name="shield-checkmark" size={28} color="#FFFFFF" />
            </View>
            <View style={dynamicStyles.modernUserInfo}>
              <Text style={dynamicStyles.modernUserName}>
                {user?.username || 'Benutzer'}
              </Text>
              <Text style={dynamicStyles.modernUserRole}>
                {user?.role === 'admin' ? 'Administrator' : 
                 user?.role === 'police' ? 'Polizeibeamter' : 
                 user?.role === 'community' ? 'Community' : 'Benutzer'} • 
                {activeTab === 'home' ? ' Dashboard' : 
                 activeTab === 'report' ? ' Meldungen' : 
                 activeTab === 'berichte' ? ' Berichte' : 
                 activeTab === 'schichten' ? ' Schichten' : 
                 activeTab === 'team' ? ' Team' : 
                 activeTab === 'database' ? ' Datenbank' : ' Profil'}
              </Text>
            </View>
          </View>
          
          <View style={dynamicStyles.modernHeaderActions}>
            {/* SOS Button */}
            <TouchableOpacity 
              style={[dynamicStyles.modernHeaderButton, { backgroundColor: colors.error }]}
              onPress={() => setShowSOSModal(true)}
            >
              <Ionicons name="warning" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            
            {/* Theme Toggle */}
            <TouchableOpacity 
              style={[dynamicStyles.modernHeaderButton, { backgroundColor: isDarkMode ? colors.accent : colors.surface }]}
              onPress={toggleTheme}
            >
              <Ionicons name={isDarkMode ? 'sunny' : 'moon'} size={22} color={isDarkMode ? '#FFFFFF' : colors.text} />
            </TouchableOpacity>
            
            {/* Admin Settings - Nur für Admins */}
            {user?.role === 'admin' && (
              <TouchableOpacity 
                style={[dynamicStyles.modernHeaderButton, { backgroundColor: colors.accent }]}
                onPress={() => setShowAdminDashboardModal(true)}
              >
                <Ionicons name="settings" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            
            {/* Profil */}
            <TouchableOpacity 
              style={[dynamicStyles.modernHeaderButton, { backgroundColor: colors.secondary }]}
              onPress={() => setShowProfileModal(true)}
            >
              <Ionicons name="person" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            
            {/* Logout */}
            <TouchableOpacity 
              style={[dynamicStyles.modernHeaderButton, { backgroundColor: colors.error }]}
              onPress={() => {
                Alert.alert(
                  'Abmelden',
                  'Möchten Sie sich wirklich abmelden?',
                  [
                    { text: 'Abbrechen', style: 'cancel' },
                    { 
                      text: 'Abmelden', 
                      style: 'destructive',
                      onPress: logout
                    }
                  ]
                );
              }}
            >
              <Ionicons name="log-out" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
      
      {renderContent()}

      {/* Modern Tab Navigation */}
      <View style={dynamicStyles.tabBar}>
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'home' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('home')}
        >
          <Ionicons 
            name={activeTab === 'home' ? 'home' : 'home-outline'} 
            size={24} 
            color={activeTab === 'home' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'home' && dynamicStyles.tabLabelActive]}>
            Übersicht
          </Text>
        </TouchableOpacity>
        
        {/* Nachrichten Tab komplett entfernt */}
        
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'report' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('report')}
        >
          <Ionicons 
            name={activeTab === 'report' ? 'alert-circle' : 'alert-circle-outline'} 
            size={24} 
            color={activeTab === 'report' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'report' && dynamicStyles.tabLabelActive]}>
            Melden
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'berichte' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('berichte')}
        >
          <Ionicons 
            name={activeTab === 'berichte' ? 'document-text' : 'document-text-outline'} 
            size={24} 
            color={activeTab === 'berichte' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'berichte' && dynamicStyles.tabLabelActive]}>
            Berichte
          </Text>
        </TouchableOpacity>
        
        {/* Schichtverwaltung Tab */}
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'schichten' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('schichten')}
        >
          <Ionicons 
            name={activeTab === 'schichten' ? 'time' : 'time-outline'} 
            size={24} 
            color={activeTab === 'schichten' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'schichten' && dynamicStyles.tabLabelActive]}>
            Schichten
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'database' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('database')}
        >
          <Ionicons 
            name={activeTab === 'database' ? 'library' : 'library-outline'} 
            size={24} 
            color={activeTab === 'database' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'database' && dynamicStyles.tabLabelActive]}>
            Datenbank
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[dynamicStyles.tabItem, activeTab === 'team' && dynamicStyles.tabItemActive]}
          onPress={() => setActiveTab('team')}
        >
          <Ionicons 
            name={activeTab === 'team' ? 'people' : 'people-outline'} 
            size={24} 
            color={activeTab === 'team' ? '#FFFFFF' : colors.textMuted} 
          />
          <Text style={[dynamicStyles.tabLabel, activeTab === 'team' && dynamicStyles.tabLabelActive]}>
            Team
          </Text>
        </TouchableOpacity>
      </View>

      {/* Profile Modal mit Dark/Light Mode */}
      <Modal
        visible={showProfileModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowProfileModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.profileModalHeader}>
            <TouchableOpacity 
              style={dynamicStyles.profileCloseButton}
              onPress={() => setShowProfileModal(false)}
            >
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </TouchableOpacity>
            
            <View style={dynamicStyles.profileHeaderContent}>
              <View style={dynamicStyles.profileIconContainer}>
                <Ionicons name="person-circle" size={48} color={colors.primary} />
              </View>
              <View style={dynamicStyles.profileTitleContainer}>
                <Text style={dynamicStyles.profileModalTitle}>Profil bearbeiten</Text>
                <Text style={dynamicStyles.profileModalSubtitle}>{user?.username} • {user?.role}</Text>
              </View>
            </View>
            
            <TouchableOpacity 
              style={dynamicStyles.profileSaveButton}
              onPress={saveProfile}
            >
              <Ionicons name="checkmark" size={20} color="#FFFFFF" />
              <Text style={dynamicStyles.profileSaveButtonText}>Speichern</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
            
            {/* Profile Photo Upload */}
            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>📸 Profilbild</Text>
              <View style={dynamicStyles.photoUploadContainer}>
                {profileData.photo ? (
                  <TouchableOpacity 
                    style={dynamicStyles.photoPreview}
                    onPress={() => {
                      Alert.alert(
                        '📸 Profilbild ändern',
                        'Möchten Sie das Profilbild ändern oder entfernen?',
                        [
                          { text: 'Abbrechen', style: 'cancel' },
                          { 
                            text: 'Entfernen', 
                            style: 'destructive',
                            onPress: () => setProfileData({...profileData, photo: ''})
                          },
                          { text: 'Neues Foto', onPress: async () => {
                            const photo = await pickImageForUser();
                            if (photo) setProfileData({...profileData, photo});
                          }}
                        ]
                      );
                    }}
                  >
                    <Image 
                      source={{ uri: profileData.photo }} 
                      style={dynamicStyles.profilePhotoPreview}
                    />
                    <View style={dynamicStyles.photoOverlay}>
                      <Ionicons name="camera" size={20} color="#FFFFFF" />
                    </View>
                  </TouchableOpacity>
                ) : (
                  <View style={dynamicStyles.photoUploadButtons}>
                    <TouchableOpacity 
                      style={[dynamicStyles.photoButton, { backgroundColor: colors.primary }]}
                      onPress={async () => {
                        const photo = await pickImageForUser();
                        if (photo) setProfileData({...profileData, photo});
                      }}
                    >
                      <Ionicons name="images" size={20} color="#FFFFFF" />
                      <Text style={dynamicStyles.photoButtonText}>Galerie</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity 
                      style={[dynamicStyles.photoButton, { backgroundColor: colors.secondary }]}
                      onPress={async () => {
                        const photo = await takePhotoForUser();
                        if (photo) setProfileData({...profileData, photo});
                      }}
                    >
                      <Ionicons name="camera" size={20} color="#FFFFFF" />
                      <Text style={dynamicStyles.photoButtonText}>Kamera</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>👤 Name</Text>
              <TextInput
                style={dynamicStyles.formInput}
                value={profileData.username}
                onChangeText={(text) => setProfileData({...profileData, username: text})}
                placeholder="Vollständiger Name"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>📞 Telefon</Text>
              <TextInput
                style={dynamicStyles.formInput}
                value={profileData.phone}
                onChangeText={(text) => setProfileData({...profileData, phone: text})}
                placeholder="Telefonnummer"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>🆔 Dienstnummer</Text>
              <TextInput
                style={dynamicStyles.formInput}
                value={profileData.service_number}
                onChangeText={(text) => setProfileData({...profileData, service_number: text})}
                placeholder="Dienstnummer"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>🎖️ Rang</Text>
              <TextInput
                style={dynamicStyles.formInput}
                value={profileData.rank}
                onChangeText={(text) => setProfileData({...profileData, rank: text})}
                placeholder="Dienstgrad"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>🏢 Abteilung</Text>
              <TextInput
                style={dynamicStyles.formInput}
                value={profileData.department}
                onChangeText={(text) => setProfileData({...profileData, department: text})}
                placeholder="Abteilung/Revier"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <Text style={dynamicStyles.sectionTitle}>🔄 Dienststatus</Text>
            {['Im Dienst', 'Pause', 'Einsatz', 'Streife', 'Nicht verfügbar'].map(status => (
              <TouchableOpacity
                key={status}
                style={[
                  dynamicStyles.statusOption,
                  userStatus === status && dynamicStyles.statusOptionActive
                ]}
                onPress={() => setUserStatus(status)}
              >
                <View style={[dynamicStyles.statusDot, { backgroundColor: getStatusColor(status) }]} />
                <Text style={[
                  dynamicStyles.statusOptionText,
                  userStatus === status && dynamicStyles.statusOptionTextActive
                ]}>
                  {status}
                </Text>
                {userStatus === status && (
                  <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}

            {/* Neue Profil-Einstellungen */}
            <Text style={dynamicStyles.sectionTitle}>🔔 Benachrichtigungen & Einstellungen</Text>
            
            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>🔊 Benachrichtigungston</Text>
              <View style={dynamicStyles.pickerContainer}>
                {['default', 'siren', 'beep', 'chime'].map(sound => (
                  <TouchableOpacity
                    key={sound}
                    style={[
                      dynamicStyles.pickerOption,
                      profileData.notification_sound === sound && dynamicStyles.pickerOptionActive
                    ]}
                    onPress={() => setProfileData({...profileData, notification_sound: sound})}
                  >
                    <Text style={[
                      dynamicStyles.pickerOptionText,
                      profileData.notification_sound === sound && dynamicStyles.pickerOptionTextActive
                    ]}>
                      {sound === 'default' ? '🔔 Standard' : 
                       sound === 'siren' ? '🚨 Sirene' :
                       sound === 'beep' ? '📱 Piep' : '🎵 Glocke'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>📳 Vibrationsmuster</Text>
              <View style={dynamicStyles.pickerContainer}>
                {['standard', 'intense', 'pulse', 'custom'].map(pattern => (
                  <TouchableOpacity
                    key={pattern}
                    style={[
                      dynamicStyles.pickerOption,
                      profileData.vibration_pattern === pattern && dynamicStyles.pickerOptionActive
                    ]}
                    onPress={() => setProfileData({...profileData, vibration_pattern: pattern})}
                  >
                    <Text style={[
                      dynamicStyles.pickerOptionText,
                      profileData.vibration_pattern === pattern && dynamicStyles.pickerOptionTextActive
                    ]}>
                      {pattern === 'standard' ? '📳 Standard' : 
                       pattern === 'intense' ? '💥 Intensiv' :
                       pattern === 'pulse' ? '🌊 Puls' : '⚙️ Benutzerdefiniert'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>🔋 Akku-schonender Modus</Text>
              <TouchableOpacity
                style={[
                  dynamicStyles.toggleButton,
                  profileData.battery_saver_mode && dynamicStyles.toggleButtonActive
                ]}
                onPress={() => setProfileData({...profileData, battery_saver_mode: !profileData.battery_saver_mode})}
              >
                <Ionicons 
                  name={profileData.battery_saver_mode ? "battery-half" : "battery-full"} 
                  size={20} 
                  color={profileData.battery_saver_mode ? colors.warning : colors.success} 
                />
                <Text style={[
                  dynamicStyles.toggleButtonText,
                  profileData.battery_saver_mode && dynamicStyles.toggleButtonTextActive
                ]}>
                  {profileData.battery_saver_mode ? '🔋 Aktiviert' : '⚡ Deaktiviert'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>⏱️ Check-In Intervall (Minuten)</Text>
              <View style={dynamicStyles.pickerContainer}>
                {[15, 30, 60, 120].map(interval => (
                  <TouchableOpacity
                    key={interval}
                    style={[
                      dynamicStyles.pickerOption,
                      profileData.check_in_interval === interval && dynamicStyles.pickerOptionActive
                    ]}
                    onPress={() => setProfileData({...profileData, check_in_interval: interval})}
                  >
                    <Text style={[
                      dynamicStyles.pickerOptionText,
                      profileData.check_in_interval === interval && dynamicStyles.pickerOptionTextActive
                    ]}>
                      {interval} Min
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Schnellzugriff entfernt wie gewünscht */}

            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Incident Details Modal mit Karte */}
      <Modal
        visible={showIncidentModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowIncidentModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowIncidentModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>Vorfall Details</Text>
            <TouchableOpacity onPress={() => openIncidentMap(selectedIncident)}>
              <Ionicons name="map" size={24} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {selectedIncident && (
            <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
              <View style={dynamicStyles.incidentDetailHeader}>
                <Text style={dynamicStyles.incidentDetailTitle}>{selectedIncident.title}</Text>
                <View style={[
                  dynamicStyles.priorityBadge, 
                  { backgroundColor: getPriorityColor(selectedIncident.priority) }
                ]}>
                  <Text style={dynamicStyles.priorityBadgeText}>
                    {selectedIncident.priority === 'high' ? '🚨 HOCH' : 
                     selectedIncident.priority === 'medium' ? '⚠️ MITTEL' : 
                     '✅ NIEDRIG'}
                  </Text>
                </View>
              </View>

              <View style={dynamicStyles.detailSection}>
                <Text style={dynamicStyles.detailLabel}>📝 Beschreibung:</Text>
                <Text style={dynamicStyles.detailText}>{selectedIncident.description}</Text>
              </View>

              <View style={dynamicStyles.detailSection}>
                <Text style={dynamicStyles.detailLabel}>📍 Ort:</Text>
                <Text style={dynamicStyles.detailText}>{selectedIncident.address}</Text>
              </View>

              <View style={dynamicStyles.detailSection}>
                <Text style={dynamicStyles.detailLabel}>🕒 Gemeldet:</Text>
                <Text style={dynamicStyles.detailText}>
                  {new Date(selectedIncident.created_at).toLocaleString('de-DE')}
                </Text>
              </View>

              <View style={dynamicStyles.actionButtons}>
                {/* Karten-Button komplett entfernt */}

                {(!selectedIncident.assigned_to || selectedIncident.assigned_to === user?.id) && (
                  <TouchableOpacity 
                    style={[dynamicStyles.takeButton, { minHeight: 48 }]} 
                    onPress={() => {
                      console.log('📱 TAKE INCIDENT BUTTON PRESSED');
                      takeIncident();
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="checkmark-circle" size={24} color="#FFFFFF" />
                    <Text style={dynamicStyles.takeButtonText}>👤 Vorfall annehmen</Text>
                  </TouchableOpacity>
                )}
                
                {selectedIncident.assigned_to === user?.id && selectedIncident.status !== 'completed' && (
                  <TouchableOpacity 
                    style={[dynamicStyles.completeButton, { minHeight: 48 }]} 
                    onPress={() => {
                      console.log('📱 COMPLETE INCIDENT BUTTON PRESSED');
                      completeSelectedIncident();
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="checkmark-done" size={24} color="#FFFFFF" />
                    <Text style={dynamicStyles.completeButtonText}>✅ ABSCHLIESSEN</Text>
                  </TouchableOpacity>
                )}
                
                {selectedIncident.assigned_to === user?.id && selectedIncident.status !== 'in_progress' && (
                  <TouchableOpacity 
                    style={[dynamicStyles.actionButton, { backgroundColor: colors.warning, minHeight: 48 }]} 
                    onPress={() => {
                      console.log('📱 IN PROGRESS BUTTON PRESSED');
                      updateIncidentStatus(selectedIncident.id, 'in_progress', selectedIncident.title);
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="construct" size={24} color="#FFFFFF" />
                    <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>⚙️ IN BEARBEITUNG</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ height: 40 }} />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Map Modal */}
      <IncidentMapModal
        visible={showMapModal}
        onClose={() => setShowMapModal(false)}
        incident={selectedIncident}
      />

      {/* Professional Report Writing/Editing Modal - Same Style as Incident */}
      <Modal
        visible={showReportModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowReportModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.profileModalHeader}>
            <TouchableOpacity 
              style={dynamicStyles.profileCloseButton}
              onPress={() => setShowReportModal(false)}
            >
              <Ionicons name="arrow-back" size={24} color={colors.textMuted} />
            </TouchableOpacity>
            
            <View style={dynamicStyles.profileHeaderContent}>
              <View style={dynamicStyles.profileIconContainer}>
                <Ionicons name="document-text" size={32} color={colors.primary} />
              </View>
              <Text style={dynamicStyles.profileTitle}>📝 Bericht erstellen</Text>
              <Text style={dynamicStyles.profileSubtitle}>
                {editingReport ? 'Bericht bearbeiten und aktualisieren' : 'Neuen Tagesbericht erfassen'}
              </Text>
            </View>
          </View>

          <ScrollView 
            style={dynamicStyles.profileContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={dynamicStyles.formContainer}>

          <KeyboardAvoidingView 
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
              {/* Report Title - Same as Incident */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>
                  📋 Bericht-Titel *
                </Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={reportFormData.title}
                  onChangeText={(text) => setReportFormData({...reportFormData, title: text})}
                  placeholder="z.B. Schichtbericht 13.09.2024"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {/* Report Content - Same styling as Incident description */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>
                  📝 Bericht-Inhalt *
                </Text>
                <TextInput
                  style={[dynamicStyles.formInput, dynamicStyles.textArea]}
                  value={reportFormData.content}
                  onChangeText={(text) => setReportFormData({...reportFormData, content: text})}
                  placeholder={`Schreiben Sie hier Ihren detaillierten Bericht...

Beispielinhalt:
• Schichtzeit von - bis
• Besondere Vorkommnisse
• Durchgeführte Patrouillen
• Wichtige Beobachtungen
• Sicherheitsrelevante Ereignisse`}
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={15}
                  textAlignVertical="top"
                />
              </View>

              {/* Optional Photo Upload Section - Same as Incident */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📸 Foto (optional)</Text>
                <Text style={dynamicStyles.formHint}>Fügen Sie Bilder zur Dokumentation hinzu</Text>
                <View style={dynamicStyles.photoUploadContainer}>
                  {reportFormData.images && reportFormData.images.length > 0 ? (
                    <TouchableOpacity 
                      style={dynamicStyles.photoPreview}
                      onPress={() => {
                        Alert.alert(
                          '📸 Foto ändern',
                          'Möchten Sie das Foto ändern oder entfernen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Entfernen', 
                              style: 'destructive',
                              onPress: () => setReportFormData(prev => ({ ...prev, images: [] }))
                            },
                            { text: 'Neues Foto', onPress: async () => {
                              const photo = await pickImageForIncident();
                              if (photo) setReportFormData(prev => ({ ...prev, images: [photo] }));
                            }}
                          ]
                        );
                      }}
                    >
                      <Image 
                        source={{ uri: reportFormData.images[0] }} 
                        style={dynamicStyles.incidentPhotoPreview}
                      />
                      <View style={dynamicStyles.photoOverlay}>
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={dynamicStyles.photoUploadButtons}>
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.primary }]}
                        onPress={async () => {
                          const photo = await pickImageForIncident();
                          if (photo) setReportFormData(prev => ({ ...prev, images: [photo] }));
                        }}
                      >
                        <Ionicons name="images" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Galerie</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.secondary }]}
                        onPress={async () => {
                          const photo = await takePhotoForIncident();
                          if (photo) setReportFormData(prev => ({ ...prev, images: [photo] }));
                        }}
                      >
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Kamera</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>

              {/* Submit Button - Same as Incident */}
              <TouchableOpacity 
                style={[dynamicStyles.submitButton, (savingReport || !reportFormData.title.trim() || !reportFormData.content.trim()) && dynamicStyles.submitButtonDisabled]}
                onPress={saveReport}
                disabled={savingReport || !reportFormData.title.trim() || !reportFormData.content.trim()}
              >
                {savingReport ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Ionicons name="checkmark-circle" size={24} color="#FFFFFF" />
                )}
                <Text style={dynamicStyles.submitButtonText}>
                  {savingReport ? 'Speichert...' : (editingReport ? 'Bericht aktualisieren' : 'Bericht erstellen')}
                </Text>
              </TouchableOpacity>

              <View style={{ height: 40 }} />
            </KeyboardAvoidingView>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Add User Modal */}
      <AddUserModal
        visible={showAddUserModal}
        onClose={() => setShowAddUserModal(false)}
        onUserAdded={() => {
          setShowAddUserModal(false);
          loadData();
          if (activeTab === 'team') {
            loadUsersByStatus();
          }
        }}
        token={token}
        theme={{ colors, isDarkMode }}
      />

      {/* Modern Team Channels Modal */}
      <Modal
        visible={showChannelChatModal}
        animationType="slide"
        onRequestClose={() => setShowChannelChatModal(false)}
      >
        <SafeAreaView style={[dynamicStyles.modernChannelsContainer, { backgroundColor: colors.background }]}>
          {/* Modern Header - System konsistent */}
          <View style={[dynamicStyles.modernChannelsHeader, { backgroundColor: colors.primary }]}>
            <TouchableOpacity 
              onPress={() => setShowChannelChatModal(false)}
              style={dynamicStyles.modernChannelsBackButton}
            >
              <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            
            <View style={dynamicStyles.modernChannelsHeaderContent}>
              <Text style={[dynamicStyles.modernChannelsTitle, { color: '#FFFFFF' }]}>Team Channels</Text>
              <Text style={[dynamicStyles.modernChannelsSubtitle, { color: 'rgba(255,255,255,0.8)' }]}>
                {availableChannels.length} verfügbare Kanäle
              </Text>
            </View>
            
            <TouchableOpacity 
              onPress={() => {
                setShowCreateChannelModal(true);
                // Lade verfügbare Mitglieder wenn Modal geöffnet wird
                loadAvailableMembers();
              }}
              style={dynamicStyles.modernChannelsAddButton}
            >
              <Ionicons name="add-circle" size={28} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          
          {/* Channels List */}
          <ScrollView 
            style={[dynamicStyles.modernChannelsList, { backgroundColor: colors.background }]}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            {/* Popular Channels Section */}
            <View style={dynamicStyles.modernChannelsSection}>
              <Text style={[dynamicStyles.modernSectionTitle, { color: colors.text }]}>
                🔥 Beliebte Kanäle
              </Text>
              
              {availableChannels.slice(0, 2).map((channel) => (
                <TouchableOpacity
                  key={channel.id}
                  style={[dynamicStyles.modernChannelCard, { backgroundColor: colors.surface }]}
                  onPress={() => {
                    setSelectedChannel(channel.id);
                    setShowChannelChatModal(false);
                    setShowModernChatModal(true);
                    loadChannelMessages(channel.id);
                    startChatRealtime();
                  }}
                  activeOpacity={0.8}
                >
                  {/* Channel Icon */}
                  <View style={[
                    dynamicStyles.modernChannelIconContainer, 
                    { backgroundColor: channel.color }
                  ]}>
                    <Text style={dynamicStyles.modernChannelEmoji}>
                      {channel.id === 'general' ? '💬' : 
                       channel.id === 'emergency' ? '🚨' : 
                       channel.id === 'service' ? '🔧' : '👑'}
                    </Text>
                  </View>
                  
                  {/* Channel Info */}
                  <View style={dynamicStyles.modernChannelInfo}>
                    <Text style={[dynamicStyles.modernChannelName, { color: colors.text }]}>
                      {channel.name}
                    </Text>
                    <Text style={[dynamicStyles.modernChannelDesc, { color: colors.textSecondary }]}>
                      {channel.description}
                    </Text>
                    <View style={dynamicStyles.modernChannelMeta}>
                      <View style={[dynamicStyles.modernChannelStatus, { backgroundColor: '#10B981' }]}>
                        <Text style={dynamicStyles.modernChannelStatusText}>Aktiv</Text>
                      </View>
                      <Text style={[dynamicStyles.modernChannelMembers, { color: colors.textMuted }]}>
                        • Online
                      </Text>
                    </View>
                  </View>
                  
                  {/* Message Count */}
                  <View style={dynamicStyles.modernChannelRight}>
                    <View style={[dynamicStyles.modernMessageBadge, { backgroundColor: channel.color }]}>
                      <Text style={dynamicStyles.modernMessageCount}>
                        {channelMessages[channel.id]?.length || 0}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
            
            {/* All Channels Section */}
            <View style={dynamicStyles.modernChannelsSection}>
              <Text style={[dynamicStyles.modernSectionTitle, { color: colors.text }]}>
                📋 Alle Kanäle
              </Text>
              
              {availableChannels.slice(2).map((channel) => (
                <TouchableOpacity
                  key={channel.id}
                  style={[dynamicStyles.modernChannelCard, { backgroundColor: colors.surface }]}
                  onPress={() => {
                    setSelectedChannel(channel.id);
                    setShowChannelChatModal(false);
                    setShowModernChatModal(true);
                    loadChannelMessages(channel.id);
                    startChatRealtime();
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[
                    dynamicStyles.modernChannelIconContainer, 
                    { backgroundColor: channel.color }
                  ]}>
                    <Text style={dynamicStyles.modernChannelEmoji}>
                      {channel.id === 'general' ? '💬' : 
                       channel.id === 'emergency' ? '🚨' : 
                       channel.id === 'service' ? '🔧' : '👑'}
                    </Text>
                  </View>
                  
                  <View style={dynamicStyles.modernChannelInfo}>
                    <Text style={[dynamicStyles.modernChannelName, { color: colors.text }]}>
                      {channel.name}
                    </Text>
                    <Text style={[dynamicStyles.modernChannelDesc, { color: colors.textSecondary }]}>
                      {channel.description}
                    </Text>
                  </View>
                  
                  <View style={dynamicStyles.modernChannelRight}>
                    <View style={[dynamicStyles.modernMessageBadge, { backgroundColor: channel.color }]}>
                      <Text style={dynamicStyles.modernMessageCount}>
                        {channelMessages[channel.id]?.length || 0}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Modern Create Channel Modal */}
      <Modal
        visible={showCreateChannelModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowCreateChannelModal(false)}
      >
        <View style={dynamicStyles.modernCreateModalOverlay}>
          <KeyboardAvoidingView 
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={dynamicStyles.modernCreateModalContent}
          >
            <View style={[dynamicStyles.modernCreateModal, { backgroundColor: colors.surface }]}>
              
              {/* Modern Header - Fixed */}
              <View style={dynamicStyles.modernCreateHeader}>
                <TouchableOpacity
                  onPress={() => {
                    setShowCreateChannelModal(false);
                    // Reset alle Felder
                    setNewChannelName('');
                    setNewChannelDescription('');
                    setSelectedChannelIcon('💬');
                    setChannelVisibility('public');
                    setSelectedMembers([]);
                  }}
                  style={dynamicStyles.modernCreateCloseButton}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
                
                <Text style={[dynamicStyles.modernCreateTitle, { color: colors.text }]}>
                  Neuen Channel erstellen
                </Text>
                
                <View style={{ width: 24 }} />
              </View>
              
              {/* Scrollable Content */}
              <ScrollView 
                style={{ flex: 1 }} 
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 100 }}
              >
              
              {/* Icon Selection */}
              <View style={dynamicStyles.modernCreateSection}>
                <Text style={[dynamicStyles.modernCreateSectionTitle, { color: colors.text }]}>
                  Channel-Icon wählen
                </Text>
                <View style={dynamicStyles.modernIconGrid}>
                  {['💬', '📢', '🔧', '🚨', '📊', '💼', '🎯', '⚡'].map((emoji, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        dynamicStyles.modernIconOption,
                        { 
                          backgroundColor: selectedChannelIcon === emoji ? colors.primary + '20' : colors.background,
                          borderColor: selectedChannelIcon === emoji ? colors.primary : colors.border,
                          borderWidth: selectedChannelIcon === emoji ? 2 : 1
                        }
                      ]}
                      onPress={() => {
                        setSelectedChannelIcon(emoji);
                        console.log('✅ Icon ausgewählt:', emoji);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={dynamicStyles.modernIconEmoji}>{emoji}</Text>
                      {selectedChannelIcon === emoji && (
                        <View style={dynamicStyles.modernIconCheckmark}>
                          <Ionicons name="checkmark" size={16} color={colors.primary} />
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              
              {/* Channel Name Input */}
              <View style={dynamicStyles.modernCreateSection}>
                <Text style={[dynamicStyles.modernCreateSectionTitle, { color: colors.text }]}>
                  Channel-Name
                </Text>
                <View style={[dynamicStyles.modernCreateInputContainer, { backgroundColor: colors.background }]}>
                  <Ionicons name="chatbubbles-outline" size={20} color={colors.textMuted} />
                  <TextInput
                    style={[dynamicStyles.modernCreateInput, { color: colors.text }]}
                    placeholder="z.B. Einsatz-Koordination"
                    placeholderTextColor={colors.textMuted}
                    value={newChannelName}
                    onChangeText={setNewChannelName}
                    autoFocus
                    maxLength={30}
                  />
                </View>
                <Text style={[dynamicStyles.modernCreateHint, { color: colors.textMuted }]}>
                  {newChannelName.length}/30 Zeichen
                </Text>
              </View>
              
              {/* Channel Description */}
              <View style={dynamicStyles.modernCreateSection}>
                <Text style={[dynamicStyles.modernCreateSectionTitle, { color: colors.text }]}>
                  Beschreibung (optional)
                </Text>
                <View style={[dynamicStyles.modernCreateInputContainer, { backgroundColor: colors.background }]}>
                  <Ionicons name="document-text-outline" size={20} color={colors.textMuted} />
                  <TextInput
                    style={[dynamicStyles.modernCreateInput, { color: colors.text }]}
                    placeholder="Kurze Beschreibung des Channels"
                    placeholderTextColor={colors.textMuted}
                    value={newChannelDescription}
                    onChangeText={setNewChannelDescription}
                    maxLength={100}
                  />
                </View>
              </View>
              
              {/* Channel Privacy */}
              <View style={dynamicStyles.modernCreateSection}>
                <Text style={[dynamicStyles.modernCreateSectionTitle, { color: colors.text }]}>
                  Sichtbarkeit
                </Text>
                
                {/* Öffentlich Option */}
                <TouchableOpacity 
                  style={[
                    dynamicStyles.modernPrivacyOption, 
                    { 
                      backgroundColor: colors.background,
                      borderColor: channelVisibility === 'public' ? colors.primary : colors.border,
                      borderWidth: channelVisibility === 'public' ? 2 : 1
                    }
                  ]}
                  onPress={() => {
                    setChannelVisibility('public');
                    console.log('✅ Sichtbarkeit: Öffentlich');
                  }}
                  activeOpacity={0.7}
                >
                  <View style={dynamicStyles.modernPrivacyLeft}>
                    <View style={[
                      dynamicStyles.modernPrivacyIcon, 
                      { backgroundColor: colors.primary + '20' }
                    ]}>
                      <Ionicons name="people" size={20} color={colors.primary} />
                    </View>
                    <View>
                      <Text style={[dynamicStyles.modernPrivacyTitle, { color: colors.text }]}>
                        Öffentlich
                      </Text>
                      <Text style={[dynamicStyles.modernPrivacyDesc, { color: colors.textMuted }]}>
                        Alle Team-Mitglieder können beitreten
                      </Text>
                    </View>
                  </View>
                  <Ionicons 
                    name={channelVisibility === 'public' ? "checkmark-circle" : "ellipse-outline"} 
                    size={24} 
                    color={channelVisibility === 'public' ? colors.primary : colors.textMuted} 
                  />
                </TouchableOpacity>
                
                {/* Privat Option */}
                <TouchableOpacity 
                  style={[
                    dynamicStyles.modernPrivacyOption, 
                    { 
                      backgroundColor: colors.background,
                      borderColor: channelVisibility === 'private' ? colors.primary : colors.border,
                      borderWidth: channelVisibility === 'private' ? 2 : 1,
                      marginTop: 12
                    }
                  ]}
                  onPress={() => {
                    setChannelVisibility('private');
                    console.log('✅ Sichtbarkeit: Privat');
                  }}
                  activeOpacity={0.7}
                >
                  <View style={dynamicStyles.modernPrivacyLeft}>
                    <View style={[
                      dynamicStyles.modernPrivacyIcon, 
                      { backgroundColor: '#F59E0B' + '20' }
                    ]}>
                      <Ionicons name="lock-closed" size={20} color="#F59E0B" />
                    </View>
                    <View>
                      <Text style={[dynamicStyles.modernPrivacyTitle, { color: colors.text }]}>
                        Privat
                      </Text>
                      <Text style={[dynamicStyles.modernPrivacyDesc, { color: colors.textMuted }]}>
                        Nur ausgewählte Mitglieder
                      </Text>
                    </View>
                  </View>
                  <Ionicons 
                    name={channelVisibility === 'private' ? "checkmark-circle" : "ellipse-outline"} 
                    size={24} 
                    color={channelVisibility === 'private' ? colors.primary : colors.textMuted} 
                  />
                </TouchableOpacity>
              </View>
              
              {/* Mitglieder-Auswahl für private Channels */}
              {channelVisibility === 'private' && (
                <View style={dynamicStyles.modernCreateSection}>
                  <Text style={[dynamicStyles.modernCreateSectionTitle, { color: colors.text }]}>
                    Mitglieder auswählen ({selectedMembers.length})
                  </Text>
                  
                  <ScrollView 
                    style={dynamicStyles.membersScrollView}
                    showsVerticalScrollIndicator={false}
                  >
                    {availableMembers.map((member) => {
                      const isSelected = selectedMembers.find(m => m.id === member.id);
                      return (
                        <TouchableOpacity
                          key={member.id}
                          style={[
                            dynamicStyles.memberSelectionItem,
                            {
                              backgroundColor: isSelected ? colors.primary + '10' : colors.background,
                              borderColor: isSelected ? colors.primary : colors.border,
                              borderWidth: isSelected ? 2 : 1
                            }
                          ]}
                          onPress={() => toggleMemberSelection(member)}
                          activeOpacity={0.7}
                        >
                          {/* Member Avatar */}
                          <View style={[
                            dynamicStyles.memberAvatar,
                            { backgroundColor: isSelected ? colors.primary : colors.textMuted }
                          ]}>
                            <Text style={[
                              dynamicStyles.memberAvatarText,
                              { color: '#FFFFFF' }
                            ]}>
                              {(member.username || member.name || 'U')[0].toUpperCase()}
                            </Text>
                          </View>
                          
                          {/* Member Info */}
                          <View style={dynamicStyles.memberInfo}>
                            <Text style={[
                              dynamicStyles.memberName,
                              { color: colors.text }
                            ]}>
                              {member.username || member.name || 'Benutzer'}
                            </Text>
                            <Text style={[
                              dynamicStyles.memberRole,
                              { color: colors.textSecondary }
                            ]}>
                              {member.role === 'admin' ? '👑 Administrator' : 
                               member.role === 'officer' ? '👮 Beamter' : 
                               '👤 Mitglied'} • {member.status || 'Verfügbar'}
                            </Text>
                          </View>
                          
                          {/* Selection Indicator */}
                          <View style={[
                            dynamicStyles.memberSelectionIndicator,
                            { backgroundColor: isSelected ? colors.primary : 'transparent' }
                          ]}>
                            {isSelected && (
                              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                    
                    {/* Empty State für Mitglieder */}
                    {availableMembers.length === 0 && (
                      <View style={dynamicStyles.membersEmptyState}>
                        <Ionicons name="people-outline" size={48} color={colors.textMuted} />
                        <Text style={[dynamicStyles.membersEmptyText, { color: colors.textMuted }]}>
                          Keine weiteren Mitglieder verfügbar
                        </Text>
                        <TouchableOpacity
                          style={[dynamicStyles.refreshMembersButton, { backgroundColor: colors.primary + '20' }]}
                          onPress={loadAvailableMembers}
                        >
                          <Ionicons name="refresh" size={16} color={colors.primary} />
                          <Text style={[dynamicStyles.refreshMembersText, { color: colors.primary }]}>
                            Aktualisieren
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </ScrollView>
                  
                  {/* Ausgewählte Mitglieder Zusammenfassung */}
                  {selectedMembers.length > 0 && (
                    <View style={[dynamicStyles.selectedMembersSummary, { backgroundColor: colors.surface }]}>
                      <Text style={[dynamicStyles.selectedMembersTitle, { color: colors.text }]}>
                        ✅ {selectedMembers.length} Mitglieder ausgewählt:
                      </Text>
                      <Text style={[dynamicStyles.selectedMembersList, { color: colors.textSecondary }]}>
                        {selectedMembers.map(m => m.username || m.name).join(', ')}
                      </Text>
                    </View>
                  )}
                </View>
              )}
              
              </ScrollView>
              
              {/* Fixed Action Buttons */}
              <View style={[dynamicStyles.modernCreateActions, { backgroundColor: colors.surface, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border }]}>
                <TouchableOpacity
                  style={[
                    dynamicStyles.modernCreateButton,
                    dynamicStyles.modernCreateCancelButton,
                    { backgroundColor: colors.background, borderColor: colors.border }
                  ]}
                  onPress={() => {
                    setShowCreateChannelModal(false);
                    // Reset alle Felder
                    setNewChannelName('');
                    setNewChannelDescription('');
                    setSelectedChannelIcon('💬');
                    setChannelVisibility('public');
                    setSelectedMembers([]);
                  }}
                >
                  <Text style={[dynamicStyles.modernCreateButtonText, { color: colors.text }]}>
                    Abbrechen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[
                    dynamicStyles.modernCreateButton,
                    dynamicStyles.modernCreatePrimaryButton,
                    { 
                      backgroundColor: newChannelName.trim() ? colors.primary : colors.border,
                      opacity: newChannelName.trim() ? 1 : 0.6
                    }
                  ]}
                  onPress={() => {
                    if (newChannelName.trim()) {
                      const newChannel = {
                        id: newChannelName.toLowerCase().replace(/\s+/g, '-'),
                        name: newChannelName.trim(),
                        description: newChannelDescription.trim() || 'Benutzerdefinierter Channel',
                        color: '#6B7280',
                        emoji: selectedChannelIcon,
                        visibility: channelVisibility,
                        members: channelVisibility === 'private' ? selectedMembers : [],
                        allowedUsers: channelVisibility === 'private' ? selectedMembers.map(m => m.id) : []
                      };
                      
                      console.log('📦 Neuer Channel erstellt:', newChannel);
                      
                      // Sende Channel-Daten an Backend
                      try {
                        const response = await fetch(`${API_URL}/api/channels`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                          },
                          body: JSON.stringify(newChannel)
                        });
                        
                        if (response.ok) {
                          console.log('✅ Channel erfolgreich im Backend erstellt');
                          setAvailableChannels(prev => [...prev, newChannel]);
                          setChannelMessages(prev => ({ ...prev, [newChannel.id]: [] }));
                        } else {
                          console.error('❌ Channel Backend-Erstellung fehlgeschlagen');
                          Alert.alert('❌ Fehler', 'Channel konnte nicht erstellt werden');
                          return;
                        }
                      } catch (error) {
                        console.error('❌ Channel API Fehler:', error);
                        Alert.alert('❌ Fehler', 'Channel konnte nicht erstellt werden');
                        return;
                      }
                      
                      // Reset Form
                      setNewChannelName('');
                      setNewChannelDescription('');
                      setSelectedChannelIcon('💬');
                      setChannelVisibility('public');
                      setSelectedMembers([]);
                      setShowCreateChannelModal(false);
                      
                      // Modern Success Alert
                      Alert.alert(
                        `${selectedChannelIcon} Channel erstellt!`,
                        `Der ${channelVisibility === 'private' ? 'private' : 'öffentliche'} Channel "${newChannel.name}" wurde erfolgreich erstellt und ist jetzt verfügbar.`,
                        [{ text: 'Perfekt!', style: 'default' }]
                      );
                    }
                  }}
                  disabled={!newChannelName.trim()}
                >
                  <Ionicons name="add-circle" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={[dynamicStyles.modernCreateButtonText, { color: '#FFFFFF' }]}>
                    Channel erstellen
                  </Text>
                </TouchableOpacity>
              </View>
              
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Professional Modern Chat Modal */}
      <Modal
        visible={showModernChatModal}
        animationType="slide"
        onRequestClose={() => {
          stopChatRealtime();
          setShowModernChatModal(false);
        }}
      >
        <SafeAreaView style={[dynamicStyles.chatContainer, { backgroundColor: colors.background }]}>
          {/* System-konsistenter Chat Header */}
          <View style={[dynamicStyles.modernChatHeader, { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <TouchableOpacity 
              onPress={() => {
                stopChatRealtime();
                setShowModernChatModal(false);
              }}
              style={[dynamicStyles.modernChatBackButton, { backgroundColor: colors.primary + '20' }]}
            >
              <Ionicons name="arrow-back" size={24} color={colors.primary} />
            </TouchableOpacity>
            
            <View style={dynamicStyles.modernChatHeaderContent}>
              <View style={dynamicStyles.modernChatChannelInfo}>
                <View style={[
                  dynamicStyles.modernChatChannelIcon, 
                  { backgroundColor: availableChannels.find(ch => ch.id === selectedChannel)?.color || colors.primary }
                ]}>
                  <Text style={dynamicStyles.modernChatChannelEmoji}>
                    {selectedChannel === 'general' ? '💬' : 
                     selectedChannel === 'emergency' ? '🚨' : 
                     selectedChannel === 'service' ? '🔧' : '👑'}
                  </Text>
                </View>
                <View style={dynamicStyles.modernChatTitleContainer}>
                  <Text style={[dynamicStyles.modernChatHeaderTitle, { color: colors.text }]}>
                    {availableChannels.find(ch => ch.id === selectedChannel)?.name || 'Chat'}
                  </Text>
                  <View style={dynamicStyles.modernChatStatusContainer}>
                    <View style={[dynamicStyles.modernOnlineIndicator, { backgroundColor: colors.success || '#10B981' }]} />
                    <Text style={[dynamicStyles.modernChatHeaderSubtitle, { color: colors.textSecondary }]}>
                      {currentChannelMessages.length === 0 ? 'Noch keine Nachrichten' : 
                       currentChannelMessages.length === 1 ? '1 Nachricht' : 
                       `${currentChannelMessages.length} Nachrichten`} • Aktiv
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            
            <View style={dynamicStyles.modernChatHeaderActions}>
              <TouchableOpacity 
                onPress={() => loadChannelMessages(selectedChannel)}
                style={[dynamicStyles.modernChatActionButton, { backgroundColor: colors.primary + '20' }]}
              >
                <Ionicons name="refresh" size={20} color={colors.primary} />
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[dynamicStyles.modernChatActionButton, { backgroundColor: colors.textMuted + '20' }]}
                onPress={() => {
                  // Optional: Channel info/settings
                }}
              >
                <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Modern Chat Messages */}
          <ScrollView
            ref={(ref) => setChatScrollViewRef(ref)}
            style={[dynamicStyles.modernChatMessagesContainer, { backgroundColor: colors.background }]}
            contentContainerStyle={dynamicStyles.modernChatMessagesContent}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              if (chatScrollViewRef) {
                chatScrollViewRef.scrollToEnd({ animated: true });
              }
            }}
          >
            {currentChannelMessages.map((message, index) => {
              const isMyMessage = message.sender_id === user?.id || message.sender_name === user?.username;
              const showAvatar = !isMyMessage && (index === 0 || currentChannelMessages[index - 1].sender_id !== message.sender_id);
              const isLastInSequence = index === currentChannelMessages.length - 1 || 
                                     currentChannelMessages[index + 1].sender_id !== message.sender_id;
              const isFirstInSequence = index === 0 || currentChannelMessages[index - 1].sender_id !== message.sender_id;

              return (
                <View 
                  key={message.id || index} 
                  style={[
                    dynamicStyles.modernMessageRow,
                    isMyMessage ? dynamicStyles.modernMyMessageRow : dynamicStyles.modernOtherMessageRow
                  ]}
                >
                  {/* Modern Avatar für andere Nachrichten */}
                  {!isMyMessage && (
                    <View style={dynamicStyles.modernMessageAvatarContainer}>
                      {showAvatar ? (
                        <View style={[
                          dynamicStyles.modernMessageAvatar, 
                          { backgroundColor: colors.primary }
                        ]}>
                          <Text style={[dynamicStyles.modernMessageAvatarText, { color: '#FFFFFF' }]}>
                            {(message.sender_name || 'U')[0].toUpperCase()}
                          </Text>
                        </View>
                      ) : (
                        <View style={dynamicStyles.modernMessageAvatarSpacer} />
                      )}
                    </View>
                  )}

                  {/* Modern Message Bubble */}
                  <View style={[
                    dynamicStyles.modernMessageBubble,
                    isMyMessage ? dynamicStyles.modernMyMessageBubble : dynamicStyles.modernOtherMessageBubble,
                    {
                      backgroundColor: isMyMessage ? colors.primary : colors.surface,
                      borderTopRightRadius: isMyMessage && isFirstInSequence ? 20 : 8,
                      borderTopLeftRadius: !isMyMessage && isFirstInSequence ? 20 : 8,
                      borderBottomRightRadius: isMyMessage && isLastInSequence ? 8 : 20,
                      borderBottomLeftRadius: !isMyMessage && isLastInSequence ? 8 : 20,
                      elevation: 1,
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.1,
                      shadowRadius: 2,
                    }
                  ]}>
                    {/* Sender Name für andere Nachrichten */}
                    {!isMyMessage && showAvatar && (
                      <Text style={[dynamicStyles.messageSender, { color: colors.primary }]}>
                        {message.sender_name || 'Benutzer'}
                      </Text>
                    )}
                    
                    {/* Modern Message Content */}
                    {message.message_type === 'voice' ? (
                      <TouchableOpacity
                        style={[
                          dynamicStyles.modernVoiceMessageContainer,
                          { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.15)' : colors.background }
                        ]}
                        onPress={() => playVoiceMessage(message.audio_data, message.id || index)}
                        activeOpacity={0.8}
                      >
                        <View style={[
                          dynamicStyles.modernVoicePlayButton,
                          { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.9)' : colors.primary }
                        ]}>
                          <Ionicons 
                            name={playingAudioId === (message.id || index) ? "pause" : "play"} 
                            size={18} 
                            color={isMyMessage ? colors.primary : '#FFFFFF'} 
                          />
                        </View>
                        
                        <View style={dynamicStyles.modernVoiceContent}>
                          <View style={[
                            dynamicStyles.modernVoiceWaveform,
                            { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.2)' : colors.border }
                          ]}>
                            {[...Array(12)].map((_, i) => (
                              <View
                                key={i}
                                style={[
                                  dynamicStyles.modernVoiceWaveBar,
                                  { 
                                    height: (playingAudioId === (message.id || index) ? 
                                      Math.sin(i * 0.5) * 8 + 12 : Math.random() * 12 + 6),
                                    backgroundColor: isMyMessage ? 'rgba(255,255,255,0.8)' : colors.primary,
                                    opacity: playingAudioId === (message.id || index) ? 0.8 : 0.6
                                  }
                                ]}
                              />
                            ))}
                          </View>
                          
                          <View style={dynamicStyles.modernVoiceInfo}>
                            <Text style={[
                              dynamicStyles.modernVoiceLabel,
                              { color: isMyMessage ? 'rgba(255,255,255,0.9)' : colors.text }
                            ]}>
                              🎙️ Sprachnachricht
                            </Text>
                            <Text style={[
                              dynamicStyles.modernVoiceDuration,
                              { color: isMyMessage ? 'rgba(255,255,255,0.7)' : colors.textMuted }
                            ]}>
                              {message.duration ? `${Math.floor(message.duration / 60)}:${(message.duration % 60).toString().padStart(2, '0')}` : '0:00'}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    ) : (
                      <Text style={[
                        dynamicStyles.messageText,
                        { color: isMyMessage ? '#FFFFFF' : colors.text }
                      ]}>
                        {message.content}
                      </Text>
                    )}
                    
                    {/* Timestamp */}
                    <Text style={[
                      dynamicStyles.messageTime,
                      { color: isMyMessage ? 'rgba(255,255,255,0.7)' : colors.textMuted }
                    ]}>
                      {new Date(message.timestamp || message.created_at).toLocaleTimeString('de-DE', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </Text>
                  </View>
                </View>
              );
            })}
            
            {/* Typing Indicator */}
            {isTyping && (
              <View style={[dynamicStyles.messageRow, dynamicStyles.otherMessageRow]}>
                <View style={dynamicStyles.messageAvatarContainer}>
                  <View style={dynamicStyles.messageAvatarSpacer} />
                </View>
                <View style={[dynamicStyles.messageBubble, dynamicStyles.otherMessageBubble, { backgroundColor: colors.surface }]}>
                  <Text style={[dynamicStyles.messageText, { color: colors.textMuted, fontStyle: 'italic' }]}>
                    Jemand schreibt...
                  </Text>
                </View>
              </View>
            )}
            
            {/* System-konsistenter Empty State */}
            {currentChannelMessages.length === 0 && (
              <View style={[dynamicStyles.modernChatEmptyState, { backgroundColor: colors.background }]}>
                <View style={[dynamicStyles.modernEmptyIcon, { backgroundColor: colors.primary + '10' }]}>
                  <Text style={dynamicStyles.modernEmptyEmoji}>
                    {selectedChannel === 'general' ? '💬' : 
                     selectedChannel === 'emergency' ? '🚨' : 
                     selectedChannel === 'service' ? '🔧' : '👑'}
                  </Text>
                </View>
                <Text style={[dynamicStyles.modernEmptyTitle, { color: colors.text }]}>
                  Noch keine Nachrichten
                </Text>
                <Text style={[dynamicStyles.modernEmptySubtext, { color: colors.textSecondary }]}>
                  Starte die Unterhaltung im {availableChannels.find(ch => ch.id === selectedChannel)?.name || 'Chat'}-Kanal
                </Text>
                <View style={[dynamicStyles.modernEmptyTips, { backgroundColor: colors.surface }]}>
                  <Text style={[dynamicStyles.modernEmptyTipsTitle, { color: colors.text }]}>💡 Tipp:</Text>
                  <Text style={[dynamicStyles.modernEmptyTipsText, { color: colors.textSecondary }]}>
                    Nachrichten werden automatisch alle 3 Sekunden aktualisiert
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Modern Chat Input with Voice Messages */}
          <KeyboardAvoidingView 
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[dynamicStyles.chatInputContainer, { backgroundColor: colors.surface }]}
          >
            {/* Voice Recording Indicator */}
            {isRecording && (
              <View style={[dynamicStyles.voiceRecordingIndicator, { backgroundColor: colors.primary + '20' }]}>
                <View style={dynamicStyles.voiceRecordingContent}>
                  <View style={[dynamicStyles.recordingPulse, { backgroundColor: '#EF4444' }]} />
                  <Text style={[dynamicStyles.recordingText, { color: colors.text }]}>
                    🎙️ Aufnahme läuft... {Math.floor(recordingDuration / 60)}:{(recordingDuration % 60).toString().padStart(2, '0')}
                  </Text>
                  <TouchableOpacity
                    onPress={sendVoiceMessage}
                    style={[dynamicStyles.voiceCompleteButton, { backgroundColor: colors.primary }]}
                  >
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      await stopRecording();
                      setRecordingDuration(0);
                    }}
                    style={[dynamicStyles.voiceCancelButton, { backgroundColor: '#EF4444' }]}
                  >
                    <Ionicons name="close" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>
            )}
            
            <View style={dynamicStyles.chatInputRow}>
              <View style={[dynamicStyles.chatInputWrapper, { backgroundColor: colors.background }]}>
                <TextInput
                  style={[dynamicStyles.chatInput, { color: colors.text }]}
                  value={newMessage}
                  onChangeText={setNewMessage}
                  placeholder="Nachricht schreiben..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  maxLength={500}
                  editable={!isRecording}
                  onFocus={() => {
                    // Auto-scroll when input is focused
                    setTimeout(() => {
                      if (chatScrollViewRef) {
                        chatScrollViewRef.scrollToEnd({ animated: true });
                      }
                    }, 200);
                  }}
                />
              </View>
              
              {/* Voice Message Button */}
              {!newMessage.trim() && !sendingMessage && (
                <TouchableOpacity
                  style={[
                    dynamicStyles.voiceButton,
                    { 
                      backgroundColor: isRecording ? '#EF4444' : colors.secondary,
                      opacity: isRecording ? 0.8 : 1
                    }
                  ]}
                  onPress={isRecording ? sendVoiceMessage : startRecording}
                  activeOpacity={0.7}
                >
                  <Ionicons 
                    name={isRecording ? "stop" : "mic"} 
                    size={20} 
                    color="#FFFFFF" 
                  />
                </TouchableOpacity>
              )}
              
              {/* Send Text Message Button */}
              {newMessage.trim() && (
                <TouchableOpacity
                  style={[
                    dynamicStyles.chatSendButton,
                    { 
                      backgroundColor: colors.primary,
                      opacity: sendingMessage ? 0.6 : 1
                    }
                  ]}
                  onPress={sendChatMessage}
                  disabled={sendingMessage || isRecording}
                >
                  {sendingMessage ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="send" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              )}
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Admin Settings Modal */}
      <Modal
        visible={showAdminSettingsModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAdminSettingsModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.modalOverlay}>
            <View style={[dynamicStyles.modalContainer, dynamicStyles.adminSettingsContainer]}>
              <View style={dynamicStyles.adminSettingsHeader}>
                <TouchableOpacity 
                  style={dynamicStyles.profileCloseButton}
                  onPress={() => setShowAdminSettingsModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
                
                <View style={dynamicStyles.adminHeaderContent}>
                  <View style={dynamicStyles.adminIconContainer}>
                    <Ionicons name="settings" size={isSmallScreen ? 32 : 48} color={colors.primary} />
                  </View>
                  <View style={dynamicStyles.adminTitleContainer}>
                    <Text style={dynamicStyles.adminModalTitle}>Admin Einstellungen</Text>
                    <Text style={dynamicStyles.adminModalSubtitle}>App-Konfiguration verwalten</Text>
                  </View>
                </View>
                
                <TouchableOpacity 
                  style={dynamicStyles.adminSaveButton}
                  onPress={saveAdminSettings}
                >
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text style={dynamicStyles.adminSaveButtonText}>Speichern</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
                
                {/* Current Configuration Display */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>📱 Aktuelle Konfiguration</Text>
                  <View style={dynamicStyles.currentConfigContainer}>
                    <Text style={dynamicStyles.configText}>📛 {appConfig.app_name}</Text>
                    <Text style={dynamicStyles.configText}>📝 {appConfig.app_subtitle}</Text>
                    <Text style={dynamicStyles.configText}>🏢 {appConfig.organization_name}</Text>
                  </View>
                </View>

                {/* FARB-MANAGEMENT-SYSTEM */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>🎨 Farb-Management</Text>
                  <Text style={dynamicStyles.formSubLabel}>Button-Farben für alle Benutzer konfigurieren</Text>
                  
                  {/* Primary Color */}
                  <View style={dynamicStyles.colorSection}>
                    <Text style={dynamicStyles.colorLabel}>🔵 Hauptfarbe (Primary)</Text>
                    <View style={dynamicStyles.colorGrid}>
                      {[
                        { name: 'Polizei-Blau', value: '#1E40AF' },
                        { name: 'Königsblau', value: '#3B82F6' },
                        { name: 'Navy', value: '#1E293B' },
                        { name: 'Slate', value: '#475569' }
                      ].map((color) => (
                        <TouchableOpacity
                          key={color.value}
                          style={[
                            dynamicStyles.colorButton,
                            { 
                              backgroundColor: color.value,
                              borderWidth: appConfig.primary_color === color.value ? 3 : 1,
                              borderColor: '#FFFFFF'
                            }
                          ]}
                          onPress={() => setAppConfig(prev => ({ ...prev, primary_color: color.value }))}
                        >
                          {appConfig.primary_color === color.value && (
                            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Success Color */}
                  <View style={dynamicStyles.colorSection}>
                    <Text style={dynamicStyles.colorLabel}>🟢 Erfolg-Farbe (Success)</Text>
                    <View style={dynamicStyles.colorGrid}>
                      {[
                        { name: 'Smaragd', value: '#10B981' },
                        { name: 'Grün', value: '#059669' },
                        { name: 'Waldgrün', value: '#047857' },
                        { name: 'Teal', value: '#0D9488' }
                      ].map((color) => (
                        <TouchableOpacity
                          key={color.value}
                          style={[
                            dynamicStyles.colorButton,
                            { 
                              backgroundColor: color.value,
                              borderWidth: appConfig.success_color === color.value ? 3 : 1,
                              borderColor: '#FFFFFF'
                            }
                          ]}
                          onPress={() => setAppConfig(prev => ({ ...prev, success_color: color.value }))}
                        >
                          {appConfig.success_color === color.value && (
                            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Warning Color */}
                  <View style={dynamicStyles.colorSection}>
                    <Text style={dynamicStyles.colorLabel}>🟠 Warnung-Farbe (Warning)</Text>
                    <View style={dynamicStyles.colorGrid}>
                      {[
                        { name: 'Amber', value: '#F59E0B' },
                        { name: 'Orange', value: '#EA580C' },
                        { name: 'Gelb', value: '#EAB308' },
                        { name: 'Gold', value: '#D97706' }
                      ].map((color) => (
                        <TouchableOpacity
                          key={color.value}
                          style={[
                            dynamicStyles.colorButton,
                            { 
                              backgroundColor: color.value,
                              borderWidth: appConfig.warning_color === color.value ? 3 : 1,
                              borderColor: '#FFFFFF'
                            }
                          ]}
                          onPress={() => setAppConfig(prev => ({ ...prev, warning_color: color.value }))}
                        >
                          {appConfig.warning_color === color.value && (
                            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Error Color */}
                  <View style={dynamicStyles.colorSection}>
                    <Text style={dynamicStyles.colorLabel}>🔴 Fehler-Farbe (Error)</Text>
                    <View style={dynamicStyles.colorGrid}>
                      {[
                        { name: 'Rot', value: '#EF4444' },
                        { name: 'Kardinal', value: '#DC2626' },
                        { name: 'Kirschrot', value: '#B91C1C' },
                        { name: 'Rose', value: '#F43F5E' }
                      ].map((color) => (
                        <TouchableOpacity
                          key={color.value}
                          style={[
                            dynamicStyles.colorButton,
                            { 
                              backgroundColor: color.value,
                              borderWidth: appConfig.error_color === color.value ? 3 : 1,
                              borderColor: '#FFFFFF'
                            }
                          ]}
                          onPress={() => setAppConfig(prev => ({ ...prev, error_color: color.value }))}
                        >
                          {appConfig.error_color === color.value && (
                            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <TouchableOpacity 
                    style={[dynamicStyles.colorApplyButton, { backgroundColor: appConfig.primary_color || colors.primary }]}
                    onPress={async () => {
                      try {
                        const response = await fetch(`${API_URL}/admin/config`, {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                          },
                          body: JSON.stringify(appConfig)
                        });
                        
                        if (response.ok) {
                          Alert.alert(
                            '✅ Erfolg',
                            'Farben wurden erfolgreich gespeichert und übernommen!',
                            [{ text: 'OK', onPress: () => {
                              // Colors will be reloaded on next app restart
                              console.log('✅ Colors saved successfully');
                            }}]
                          );
                        } else {
                          throw new Error('Fehler beim Speichern');
                        }
                      } catch (error) {
                        console.error('❌ Farb-Config Fehler:', error);
                        Alert.alert('❌ Fehler', 'Farben konnten nicht gespeichert werden. Versuchen Sie es erneut.');
                      }
                    }}
                  >
                    <Ionicons name="color-palette" size={20} color="#FFFFFF" />
                    <Text style={dynamicStyles.colorApplyButtonText}>Farben anwenden</Text>
                  </TouchableOpacity>
                </View>

                {/* App Icon Upload */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>🎨 App-Icon</Text>
                  <View style={dynamicStyles.photoUploadContainer}>
                    {adminSettingsData.app_icon ? (
                      <TouchableOpacity 
                        style={dynamicStyles.iconPreview}
                        onPress={() => {
                          Alert.alert(
                            '🎨 App-Icon ändern',
                            'Möchten Sie das App-Icon ändern oder entfernen?',
                            [
                              { text: 'Abbrechen', style: 'cancel' },
                              { 
                                text: 'Entfernen', 
                                style: 'destructive',
                                onPress: () => setAdminSettingsData(prev => ({...prev, app_icon: ''}))
                              },
                              { text: 'Neues Icon', onPress: pickIconForApp }
                            ]
                          );
                        }}
                      >
                        <Image 
                          source={{ uri: adminSettingsData.app_icon }} 
                          style={dynamicStyles.iconPreviewImage}
                        />
                        <View style={dynamicStyles.photoOverlay}>
                          <Ionicons name="camera" size={20} color="#FFFFFF" />
                        </View>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity 
                        style={dynamicStyles.iconUploadButton}
                        onPress={pickIconForApp}
                      >
                        <Ionicons name="image" size={32} color={colors.primary} />
                        <Text style={dynamicStyles.iconUploadText}>App-Icon auswählen</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* App Name */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>📛 App-Name</Text>
                  <TextInput
                    style={dynamicStyles.formInput}
                    value={adminSettingsData.app_name}
                    onChangeText={(text) => setAdminSettingsData(prev => ({...prev, app_name: text}))}
                    placeholder={appConfig.app_name}
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                {/* App Subtitle */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>📝 App-Untertitel</Text>
                  <TextInput
                    style={dynamicStyles.formInput}
                    value={adminSettingsData.app_subtitle}
                    onChangeText={(text) => setAdminSettingsData(prev => ({...prev, app_subtitle: text}))}
                    placeholder={appConfig.app_subtitle}
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                {/* Organization Name */}
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.formLabel}>🏢 Organisation</Text>
                  <TextInput
                    style={dynamicStyles.formInput}
                    value={adminSettingsData.organization_name}
                    onChangeText={(text) => setAdminSettingsData(prev => ({...prev, organization_name: text}))}
                    placeholder={appConfig.organization_name}
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <View style={{ height: 40 }} />
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Person Modal - Personendatenbank */}
      <Modal
        visible={showPersonModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowPersonModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowPersonModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              {editingPerson ? '✏️ Person bearbeiten' : '👤 Person hinzufügen'}
            </Text>
            <TouchableOpacity 
              onPress={savePerson}
              disabled={savingPerson}
            >
              {savingPerson ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Text style={dynamicStyles.saveButtonText}>Speichern</Text>
              )}
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView 
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
              
              {/* Photo Upload Section */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📸 Foto der Person</Text>
                <View style={dynamicStyles.photoUploadContainer}>
                  {personFormData.photo ? (
                    <TouchableOpacity 
                      style={dynamicStyles.photoPreview}
                      onPress={() => {
                        Alert.alert(
                          '📸 Foto ändern',
                          'Möchten Sie das Foto ändern oder entfernen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Entfernen', 
                              style: 'destructive',
                              onPress: () => setPersonFormData({...personFormData, photo: ''})
                            },
                            { text: 'Neues Foto', onPress: pickImageForPerson }
                          ]
                        );
                      }}
                    >
                      <Image 
                        source={{ uri: personFormData.photo }} 
                        style={dynamicStyles.photoPreviewImage}
                      />
                      <View style={dynamicStyles.photoOverlay}>
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={dynamicStyles.photoUploadButtons}>
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.primary }]}
                        onPress={pickImageForPerson}
                      >
                        <Ionicons name="images" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Galerie</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={[dynamicStyles.photoButton, { backgroundColor: colors.secondary }]}
                        onPress={takePhotoForPerson}
                      >
                        <Ionicons name="camera" size={20} color="#FFFFFF" />
                        <Text style={dynamicStyles.photoButtonText}>Kamera</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>👤 Vorname *</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.first_name}
                  onChangeText={(text) => setPersonFormData({...personFormData, first_name: text})}
                  placeholder="Vorname"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>👤 Nachname *</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.last_name}
                  onChangeText={(text) => setPersonFormData({...personFormData, last_name: text})}
                  placeholder="Nachname"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>🏠 Adresse</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.address}
                  onChangeText={(text) => setPersonFormData({...personFormData, address: text})}
                  placeholder="Straße, PLZ Ort"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>🎂 Alter</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.age}
                  onChangeText={(text) => setPersonFormData({...personFormData, age: text})}
                  placeholder="Alter in Jahren"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📅 Geburtsdatum</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.birth_date}
                  onChangeText={(text) => setPersonFormData({...personFormData, birth_date: text})}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📊 Status</Text>
                <View style={dynamicStyles.pickerContainer}>
                  <TouchableOpacity 
                    style={[
                      dynamicStyles.pickerButton, 
                      personFormData.status === 'vermisst' && dynamicStyles.pickerButtonActive
                    ]}
                    onPress={() => setPersonFormData({...personFormData, status: 'vermisst'})}
                  >
                    <Text style={[
                      dynamicStyles.pickerButtonText,
                      personFormData.status === 'vermisst' && dynamicStyles.pickerButtonTextActive
                    ]}>⚠️ Vermisst</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[
                      dynamicStyles.pickerButton, 
                      personFormData.status === 'gesucht' && dynamicStyles.pickerButtonActive
                    ]}
                    onPress={() => setPersonFormData({...personFormData, status: 'gesucht'})}
                  >
                    <Text style={[
                      dynamicStyles.pickerButtonText,
                      personFormData.status === 'gesucht' && dynamicStyles.pickerButtonTextActive
                    ]}>🚨 Gesucht</Text>
                  </TouchableOpacity>
                
                </View>
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📝 Beschreibung</Text>
                <TextInput
                  style={[dynamicStyles.formInput, dynamicStyles.reportTextArea]}
                  value={personFormData.description}
                  onChangeText={(text) => setPersonFormData({...personFormData, description: text})}
                  placeholder="Aussehen, Besonderheiten, weitere Details..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📍 Zuletzt gesehen</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.last_seen_location}
                  onChangeText={(text) => setPersonFormData({...personFormData, last_seen_location: text})}
                  placeholder="Ort wo Person zuletzt gesehen wurde"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📅 Datum zuletzt gesehen</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.last_seen_date}
                  onChangeText={(text) => setPersonFormData({...personFormData, last_seen_date: text})}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>📞 Kontaktinformationen</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.contact_info}
                  onChangeText={(text) => setPersonFormData({...personFormData, contact_info: text})}
                  placeholder="Angehörige, Notfallkontakt, etc."
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>🆔 Fallnummer</Text>
                <TextInput
                  style={dynamicStyles.formInput}
                  value={personFormData.case_number}
                  onChangeText={(text) => setPersonFormData({...personFormData, case_number: text})}
                  placeholder="z.B. VM-2024-001"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>⚡ Priorität</Text>
                <View style={dynamicStyles.pickerContainer}>
                  <TouchableOpacity 
                    style={[
                      dynamicStyles.pickerButton, 
                      personFormData.priority === 'low' && dynamicStyles.pickerButtonActive
                    ]}
                    onPress={() => setPersonFormData({...personFormData, priority: 'low'})}
                  >
                    <Text style={[
                      dynamicStyles.pickerButtonText,
                      personFormData.priority === 'low' && dynamicStyles.pickerButtonTextActive
                    ]}>🟢 Niedrig</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[
                      dynamicStyles.pickerButton, 
                      personFormData.priority === 'medium' && dynamicStyles.pickerButtonActive
                    ]}
                    onPress={() => setPersonFormData({...personFormData, priority: 'medium'})}
                  >
                    <Text style={[
                      dynamicStyles.pickerButtonText,
                      personFormData.priority === 'medium' && dynamicStyles.pickerButtonTextActive
                    ]}>🟡 Mittel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[
                      dynamicStyles.pickerButton, 
                      personFormData.priority === 'high' && dynamicStyles.pickerButtonActive
                    ]}
                    onPress={() => setPersonFormData({...personFormData, priority: 'high'})}
                  >
                    <Text style={[
                      dynamicStyles.pickerButtonText,
                      personFormData.priority === 'high' && dynamicStyles.pickerButtonTextActive
                    ]}>🔴 Hoch</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={{ height: 40 }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* ALLE ALTEN ADMIN MODALS ENTFERNT - NUR NEUE VERSIONEN BEHALTEN */}

      {/* ALTE BENUTZERÜBERSICHT MODAL ENTFERNT - NUR NEUE VERSION BEHALTEN */}

      {/* ALTES TEAM CREATION MODAL ENTFERNT - NUR NEUE VERSION BEHALTEN */}

      {/* Benutzer-Auswahl Modal für Team-Erstellung */}
      <Modal
        visible={showUserSelectionModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowUserSelectionModal(false)}
      >
        <SafeAreaView style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContainer}>
            <View style={dynamicStyles.modalHeader}>
              <TouchableOpacity 
                style={dynamicStyles.closeButton}
                onPress={() => setShowUserSelectionModal(false)}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
              <Text style={dynamicStyles.modalTitle}>👥 Benutzer auswählen</Text>
              <TouchableOpacity 
                style={dynamicStyles.confirmButton}
                onPress={() => {
                  setShowUserSelectionModal(false);
                  Alert.alert('✅ Ausgewählt', `${selectedUsers.length} Benutzer für das Team ausgewählt`);
                }}
              >
                <Text style={dynamicStyles.confirmButtonText}>Fertig</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
              {userOverviewList.map((user, index) => (
                <TouchableOpacity 
                  key={user.id || index} 
                  style={[
                    dynamicStyles.userSelectionCard,
                    selectedUsers.includes(user.id) && dynamicStyles.userSelectionCardSelected
                  ]}
                  onPress={() => {
                    if (selectedUsers.includes(user.id)) {
                      setSelectedUsers(prev => prev.filter(id => id !== user.id));
                    } else {
                      setSelectedUsers(prev => [...prev, user.id]);
                    }
                  }}
                >
                  <View style={dynamicStyles.userSelectionHeader}>
                    <View style={dynamicStyles.userAvatarContainer}>
                      <Ionicons name="person" size={20} color={colors.primary} />
                    </View>
                    <View style={dynamicStyles.userSelectionInfo}>
                      <Text style={dynamicStyles.userSelectionName}>{user.username}</Text>
                      <Text style={dynamicStyles.userSelectionEmail}>{user.email}</Text>
                    </View>
                    <View style={dynamicStyles.selectionIndicator}>
                      {selectedUsers.includes(user.id) ? (
                        <Ionicons name="checkmark-circle" size={24} color={colors.success} />
                      ) : (
                        <Ionicons name="radio-button-off" size={24} color={colors.textMuted} />
                      )}
                    </View>
                  </View>
                  
                  <View style={dynamicStyles.userSelectionDetails}>
                    <Text style={dynamicStyles.userSelectionDetail}>
                      🏢 Team: {user.teamName || 'Nicht zugewiesen'}
                    </Text>
                    <Text style={dynamicStyles.userSelectionDetail}>
                      🗺️ Bezirk: {user.districtName || 'Nicht zugewiesen'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
              
              {userOverviewList.length === 0 && (
                <View style={dynamicStyles.emptyState}>
                  <Ionicons name="people-outline" size={48} color={colors.textMuted} />
                  <Text style={dynamicStyles.emptyStateText}>Keine Benutzer verfügbar</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Person Detail Modal - Nur lesen */}
      <Modal
        visible={showPersonDetailModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowPersonDetailModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowPersonDetailModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              👤 Person Details
            </Text>
            <TouchableOpacity 
              onPress={() => {
                setShowPersonDetailModal(false);
                editPerson(selectedPerson);
              }}
              style={dynamicStyles.editHeaderButton}
            >
              <Ionicons name="create" size={20} color={colors.primary} />
              <Text style={[dynamicStyles.saveButtonText, { color: colors.primary }]}>Bearbeiten</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
            {selectedPerson && (
              <>
                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>📋 Grunddaten</Text>
                  
                  {/* Person Photo */}
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📸 Foto:</Text>
                    <View style={dynamicStyles.photoContainer}>
                      {selectedPerson.photo ? (
                        <TouchableOpacity onPress={() => {
                          // Vollbild anzeigen 
                          Alert.alert('📸 Foto', 'Foto in voller Größe anzeigen', [
                            { text: 'OK' }
                          ]);
                        }}>
                          <Image 
                            source={{ uri: selectedPerson.photo }} 
                            style={dynamicStyles.personPhoto}
                          />
                        </TouchableOpacity>
                      ) : (
                        <View style={dynamicStyles.noPhotoContainer}>
                          <Ionicons name="person" size={40} color={colors.textMuted} />
                          <Text style={dynamicStyles.noPhotoText}>Kein Foto</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>👤 Name:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedPerson.first_name} {selectedPerson.last_name}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🏠 Adresse:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedPerson.address || 'Nicht angegeben'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🎂 Alter:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedPerson.age ? `${selectedPerson.age} Jahre` : 'Nicht angegeben'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📅 Geburtsdatum:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedPerson.birth_date || 'Nicht angegeben'}
                    </Text>
                  </View>
                </View>

                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>📊 Status</Text>
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>Status:</Text>
                    <View style={[
                      dynamicStyles.statusBadge,
                      {
                        backgroundColor: selectedPerson.status === 'vermisst' ? colors.warning + '20' :
                                       selectedPerson.status === 'gesucht' ? colors.error + '20' :
                                       colors.primary + '20',
                        borderColor: selectedPerson.status === 'vermisst' ? colors.warning :
                                   selectedPerson.status === 'gesucht' ? colors.error :
                                    colors.primary
                      }
                    ]}>
                      <Text style={[
                        dynamicStyles.statusBadgeText,
                        {
                          color: selectedPerson.status === 'vermisst' ? colors.warning :
                                 selectedPerson.status === 'gesucht' ? colors.error :
                                  colors.primary
                        }
                      ]}>
                        {selectedPerson.status === 'vermisst' ? '⚠️ Vermisst' :
                         selectedPerson.status === 'gesucht' ? '🚨 Gesucht' :
                         
                         '📋 ' + (selectedPerson.status || 'Unbekannt')}
                      </Text>
                    </View>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>⚡ Priorität:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedPerson.priority === 'low' ? '🟢 Niedrig' :
                       selectedPerson.priority === 'medium' ? '🟡 Mittel' :
                       selectedPerson.priority === 'high' ? '🔴 Hoch' : 'Mittel'}
                    </Text>
                  </View>

                  {selectedPerson.case_number && (
                    <View style={dynamicStyles.detailRow}>
                      <Text style={dynamicStyles.detailLabel}>🆔 Fallnummer:</Text>
                      <Text style={dynamicStyles.detailValue}>#{selectedPerson.case_number}</Text>
                    </View>
                  )}
                </View>

                {(selectedPerson.last_seen_location || selectedPerson.last_seen_date) && (
                  <View style={dynamicStyles.detailCard}>
                    <Text style={dynamicStyles.detailSectionTitle}>📍 Zuletzt gesehen</Text>
                    
                    {selectedPerson.last_seen_location && (
                      <View style={dynamicStyles.detailRow}>
                        <Text style={dynamicStyles.detailLabel}>📍 Ort:</Text>
                        <Text style={dynamicStyles.detailValue}>{selectedPerson.last_seen_location}</Text>
                      </View>
                    )}

                    {selectedPerson.last_seen_date && (
                      <View style={dynamicStyles.detailRow}>
                        <Text style={dynamicStyles.detailLabel}>📅 Datum:</Text>
                        <Text style={dynamicStyles.detailValue}>{selectedPerson.last_seen_date}</Text>
                      </View>
                    )}
                  </View>
                )}

                {selectedPerson.description && (
                  <View style={dynamicStyles.detailCard}>
                    <Text style={dynamicStyles.detailSectionTitle}>📝 Beschreibung</Text>
                    <Text style={dynamicStyles.detailDescription}>{selectedPerson.description}</Text>
                  </View>
                )}

                {selectedPerson.contact_info && (
                  <View style={dynamicStyles.detailCard}>
                    <Text style={dynamicStyles.detailSectionTitle}>📞 Kontaktinformationen</Text>
                    <Text style={dynamicStyles.detailDescription}>{selectedPerson.contact_info}</Text>
                  </View>
                )}

                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>ℹ️ Fallverwaltung</Text>
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>👮 Erstellt von:</Text>
                    <Text style={dynamicStyles.detailValue}>{selectedPerson.created_by_name}</Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📅 Erstellt am:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {new Date(selectedPerson.created_at).toLocaleDateString('de-DE', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📝 Letzte Änderung:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {new Date(selectedPerson.updated_at).toLocaleDateString('de-DE', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </Text>
                  </View>
                </View>

                {/* Person Actions */}
                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>🎯 Person-Aktionen</Text>
                  
                  {/* Erledigt Button - nur anzeigen wenn nicht bereits erledigt */}
                  {selectedPerson.status !== 'erledigt' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.success, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '✅ Person erledigt',
                          `"${selectedPerson.first_name} ${selectedPerson.last_name}" als erledigt markieren?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ja, ERLEDIGT', 
                              onPress: () => updatePersonStatus(selectedPerson.id, 'erledigt', `${selectedPerson.first_name} ${selectedPerson.last_name}`)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        ✅ Als erledigt markieren
                      </Text>
                    </TouchableOpacity>
                  )}

                </View>

                <View style={{ height: 40 }} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Incident Map Modal */}
      <IncidentMapModal 
        visible={showIncidentMap}
        incident={selectedIncident}
        onClose={() => setShowIncidentMap(false)}
      />

      {/* Incident Detail Modal */}
      <Modal
        visible={showIncidentDetailModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowIncidentDetailModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowIncidentDetailModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>🚨 Vorfall Details</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView style={dynamicStyles.modalContent}>
            {selectedIncident && (
              <>
                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>📋 Vorfall-Information</Text>
                  
                  {/* Incident Photo */}
                  {selectedIncident.images && selectedIncident.images.length > 0 && (
                    <View style={dynamicStyles.detailRow}>
                      <Text style={dynamicStyles.detailLabel}>📸 Foto:</Text>
                      <View style={dynamicStyles.photoContainer}>
                        <TouchableOpacity onPress={() => {
                          Alert.alert('📸 Vorfall-Foto', 'Foto des Vorfalls in voller Größe', [
                            { text: 'OK' }
                          ]);
                        }}>
                          <Image 
                            source={{ uri: selectedIncident.images[0] }} 
                            style={dynamicStyles.incidentDetailPhoto}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🚨 Titel:</Text>
                    <Text style={dynamicStyles.detailValue}>{selectedIncident.title}</Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📝 Beschreibung:</Text>
                    <Text style={dynamicStyles.detailDescription}>{selectedIncident.description}</Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📍 Adresse:</Text>
                    <Text style={dynamicStyles.detailValue}>{selectedIncident.address}</Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🕒 Gemeldet:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedIncident.created_at ? new Date(selectedIncident.created_at).toLocaleString('de-DE') : 'Unbekannt'}
                    </Text>
                  </View>
                </View>

                {/* Standort-Karte */}
                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>🗺️ Standort-Karte</Text>
                  <GoogleMapsView incident={selectedIncident} />
                </View>

                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>📊 Status & Priorität</Text>
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>Status:</Text>
                    <View style={[
                      dynamicStyles.statusBadge,
                      {
                        backgroundColor: selectedIncident.status === 'open' ? colors.error + '20' :
                                       selectedIncident.status === 'in_progress' ? colors.warning + '20' :
                                       colors.success + '20',
                        borderColor: selectedIncident.status === 'open' ? colors.error :
                                   selectedIncident.status === 'in_progress' ? colors.warning :
                                   colors.success
                      }
                    ]}>
                      <Text style={[
                        dynamicStyles.statusBadgeText,
                        {
                          color: selectedIncident.status === 'open' ? colors.error :
                                 selectedIncident.status === 'in_progress' ? colors.warning :
                                 colors.success
                        }
                      ]}>
                        {selectedIncident.status === 'open' ? '🔴 Offen' :
                         selectedIncident.status === 'in_progress' ? '🟡 In Bearbeitung' :
                         '🟢 Abgeschlossen'}
                      </Text>
                    </View>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>⚡ Priorität:</Text>
                    <Text style={[
                      dynamicStyles.detailValue,
                      {
                        color: selectedIncident.priority === 'high' ? colors.error :
                               selectedIncident.priority === 'medium' ? colors.warning :
                               colors.success
                      }
                    ]}>
                      {selectedIncident.priority === 'high' ? '🔴 HOCH' :
                       selectedIncident.priority === 'medium' ? '🟡 MITTEL' :
                       '🟢 NIEDRIG'}
                    </Text>
                  </View>

                  {selectedIncident.assigned_to_name && (
                    <View style={dynamicStyles.detailRow}>
                      <Text style={dynamicStyles.detailLabel}>👤 Angenommen von:</Text>
                      <Text style={dynamicStyles.detailValue}>{selectedIncident.assigned_to_name}</Text>
                    </View>
                  )}

                  {selectedIncident.assigned_at && (
                    <View style={dynamicStyles.detailRow}>
                      <Text style={dynamicStyles.detailLabel}>🕒 Angenommen am:</Text>
                      <Text style={dynamicStyles.detailValue}>
                        {new Date(selectedIncident.assigned_at).toLocaleDateString('de-DE')} um {new Date(selectedIncident.assigned_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                  )}

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📅 Erstellt am:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {new Date(selectedIncident.created_at).toLocaleDateString('de-DE')} um {new Date(selectedIncident.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>

                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>🎯 Aktionen</Text>
                  
                {/* Auf Karte zeigen Button entfernt */}

                  {/* Annehmen Button - falls Vorfall noch nicht zugewiesen ist */}
                  {!selectedIncident.assigned_to && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.primary, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '👤 Vorfall annehmen',
                          `"${selectedIncident.title}" annehmen und selbst bearbeiten?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ja, ANNEHMEN', 
                              onPress: () => assignIncidentToSelf(selectedIncident.id, selectedIncident.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="person-add" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        👤 Vorfall annehmen
                      </Text>
                    </TouchableOpacity>
                  )}

                  {/* In Bearbeitung Button - Incident auf in_progress setzen */}
                  {selectedIncident.status !== 'in_progress' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.warning, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '⚙️ Status ändern',
                          `"${selectedIncident.title}" auf "IN BEARBEITUNG" setzen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ja, IN BEARBEITUNG', 
                              onPress: () => updateIncidentStatus(selectedIncident.id, 'in_progress', selectedIncident.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="cog" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        ⚙️ IN BEARBEITUNG
                      </Text>
                    </TouchableOpacity>
                  )}

                  {/* Abschließen Button */}
                  <TouchableOpacity
                    style={[dynamicStyles.actionButton, { backgroundColor: colors.success, marginBottom: 12 }]}
                    onPress={() => {
                      Alert.alert(
                        '✅ Vorfall abschließen',
                        `"${selectedIncident.title}" abschließen?`,
                        [
                          { text: 'Abbrechen', style: 'cancel' },
                          { 
                            text: 'Ja, ABSCHLIESSEN', 
                            onPress: () => {
                              completeIncident(selectedIncident.id, selectedIncident.title);
                              setShowIncidentDetailModal(false);
                            }
                          }
                        ]
                      );
                    }}
                  >
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                    <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                      ✅ ABGESCHLOSSEN
                    </Text>
                  </TouchableOpacity>

                  {user?.role === 'admin' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.error }]}
                      onPress={() => {
                        Alert.alert(
                          '🗑️ Vorfall löschen',
                          `"${selectedIncident.title}" wirklich löschen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ja, LÖSCHEN', 
                              style: 'destructive',
                              onPress: () => {
                                deleteIncident(selectedIncident.id, selectedIncident.title);
                                setShowIncidentDetailModal(false);
                              }
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="trash" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        🗑️ Vorfall löschen
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ height: 40 }} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Incident Map Modal - SIMPLE VERSION */}
      <Modal
        visible={showIncidentMap}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowIncidentMap(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowIncidentMap(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              🗺️ {selectedIncident?.title || 'Vorfall auf Karte'}
            </Text>
            <View style={{ width: 24 }} />
          </View>
          
          <View style={{ flex: 1, padding: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 16, color: colors.text }}>
              📋 Vorfall-Details
            </Text>
            
            {selectedIncident && (
              <View>
                <Text style={{ fontSize: 16, marginBottom: 8, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Titel:</Text> {selectedIncident.title}
                </Text>
                <Text style={{ fontSize: 16, marginBottom: 8, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Beschreibung:</Text> {selectedIncident.description || 'Keine Beschreibung'}
                </Text>
                <Text style={{ fontSize: 16, marginBottom: 8, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Standort:</Text> {selectedIncident.address || selectedIncident.location || 'Unbekannt'}
                </Text>
                <Text style={{ fontSize: 16, marginBottom: 8, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Priorität:</Text> {selectedIncident.priority || 'Nicht gesetzt'}
                </Text>
                <Text style={{ fontSize: 16, marginBottom: 8, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Status:</Text> {selectedIncident.status || 'Offen'}
                </Text>
                <Text style={{ fontSize: 16, marginBottom: 16, color: colors.text }}>
                  <Text style={{ fontWeight: '600' }}>Gemeldet am:</Text> {selectedIncident.created_at ? 
                    new Date(selectedIncident.created_at).toLocaleString('de-DE') : 
                    'Unbekannt'
                  }
                </Text>
              </View>
            )}
            
            
            <TouchableOpacity 
              style={{
                backgroundColor: colors.primary,
                padding: 16,
                borderRadius: 12,
                alignItems: 'center',
                marginTop: 20
              }}
              onPress={() => setShowIncidentMap(false)}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 16 }}>
                ✅ Schließen
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Private Message Modal */}
      <Modal
        visible={showPrivateMessageModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowPrivateMessageModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowPrivateMessageModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              💬 Private Nachricht an {selectedRecipient?.username}
            </Text>
            <TouchableOpacity 
              onPress={sendPrivateMessage}
              disabled={!privateMessage.trim() || sendingPrivateMessage}
            >
              {sendingPrivateMessage ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={[
                  dynamicStyles.saveButtonText,
                  { opacity: privateMessage.trim() ? 1 : 0.5 }
                ]}>Senden</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={dynamicStyles.modalContent}>
            {/* Benutzerauswahl wenn kein Empfänger gewählt */}
            {!selectedRecipient && (
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.formLabel}>
                  👥 Empfänger auswählen
                </Text>
                <ScrollView style={dynamicStyles.userSelectionContainer}>
                  {Object.entries(usersByStatus).map(([status, users]) => (
                    <View key={status}>
                      <Text style={dynamicStyles.statusHeaderText}>
                        {status} ({users.length})
                      </Text>
                      {users.map((user) => (
                        <TouchableOpacity
                          key={user.id}
                          style={dynamicStyles.userSelectionItem}
                          onPress={() => setSelectedRecipient(user)}
                        >
                          <Ionicons name="person-circle" size={40} color={colors.primary} />
                          <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={dynamicStyles.userSelectionName}>
                              {user.username}
                            </Text>
                            <Text style={dynamicStyles.userSelectionDetails}>
                              {user.rank} • {user.department} • {user.service_number}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Nachrichtenformular wenn Empfänger gewählt */}
            {selectedRecipient && (
              <View style={dynamicStyles.formGroup}>
                <TouchableOpacity 
                  style={dynamicStyles.recipientHeader}
                  onPress={() => setSelectedRecipient(null)}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.primary} />
                  <Text style={dynamicStyles.formLabel}>
                    📩 Nachricht an {selectedRecipient?.username}
                  </Text>
                </TouchableOpacity>
                <TextInput
                  style={[dynamicStyles.formInput, dynamicStyles.textArea]}
                  value={privateMessage}
                  onChangeText={setPrivateMessage}
                  placeholder="Schreiben Sie Ihre private Nachricht hier..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={4}
                  maxLength={500}
                />
                <Text style={dynamicStyles.submitNote}>
                  {privateMessage.length}/500 Zeichen
                </Text>
              </View>
            )}

            {/* Submit Button nur anzeigen wenn Empfänger gewählt */}
            {selectedRecipient && (
              <TouchableOpacity
                style={[
                  dynamicStyles.submitButton,
                  (!privateMessage.trim() || sendingPrivateMessage) && dynamicStyles.submitButtonDisabled
                ]}
                onPress={sendPrivateMessage}
                disabled={!privateMessage.trim() || sendingPrivateMessage}
              >
                {sendingPrivateMessage ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="send" size={20} color="#FFFFFF" />
                    <Text style={dynamicStyles.submitButtonText}>
                      📤 Nachricht senden
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            <Text style={dynamicStyles.submitNote}>
              💡 Der Empfänger erhält eine Benachrichtigung über Ihre Nachricht.
            </Text>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Chat Reply Modal */}
      <Modal
        visible={showChatModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowChatModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowChatModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              💬 Antwort an {selectedChat?.sender_name}
            </Text>
            <TouchableOpacity 
              onPress={sendChatReply}
              disabled={!chatReply.trim() || sendingPrivateMessage}
            >
              {sendingPrivateMessage ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={[
                  dynamicStyles.saveButtonText,
                  { opacity: chatReply.trim() ? 1 : 0.5 }
                ]}>Senden</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={dynamicStyles.modalContent}>
            {/* Original Message */}
            <View style={dynamicStyles.detailCard}>
              <Text style={dynamicStyles.detailSectionTitle}>
                💬 Ursprüngliche Nachricht
              </Text>
              <Text style={dynamicStyles.detailDescription}>
                "{selectedChat?.content}"
              </Text>
              <Text style={[dynamicStyles.detailValue, { textAlign: 'left', marginTop: 8 }]}>
                🕒 {selectedChat?.created_at ? 
                  new Date(selectedChat.created_at).toLocaleString('de-DE') : 
                  'Unbekannte Zeit'
                }
              </Text>
            </View>

            {/* Reply Form */}
            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.formLabel}>
                📤 Ihre Antwort
              </Text>
              <TextInput
                style={[dynamicStyles.formInput, dynamicStyles.textArea]}
                value={chatReply}
                onChangeText={setChatReply}
                placeholder="Antworten Sie hier auf die Nachricht..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                maxLength={500}
              />
              <Text style={dynamicStyles.submitNote}>
                {chatReply.length}/500 Zeichen
              </Text>
            </View>

            <TouchableOpacity
              style={[
                dynamicStyles.submitButton,
                (!chatReply.trim() || sendingPrivateMessage) && dynamicStyles.submitButtonDisabled
              ]}
              onPress={sendChatReply}
              disabled={!chatReply.trim() || sendingPrivateMessage}
            >
              {sendingPrivateMessage ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="send" size={20} color="#FFFFFF" />
                  <Text style={dynamicStyles.submitButtonText}>
                    📤 Antwort senden
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={dynamicStyles.submitNote}>
              💡 {selectedChat?.sender_name} erhält eine Benachrichtigung über Ihre Antwort.
            </Text>
          </View>
        </SafeAreaView>
      </Modal>

      {/* All Messages Modal */}
      <Modal
        visible={showAllMessagesModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAllMessagesModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAllMessagesModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              💬 Alle Nachrichten ({allMessages.length})
            </Text>
            <TouchableOpacity onPress={() => loadAllMessages()}>
              <Ionicons name="refresh" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={dynamicStyles.modalContent}>
            {allMessages.length === 0 ? (
              <View style={dynamicStyles.emptyState}>
                <Ionicons name="mail-open" size={64} color={colors.secondary} style={dynamicStyles.emptyIcon} />
                <Text style={dynamicStyles.emptyText}>Keine Nachrichten</Text>
                <Text style={dynamicStyles.emptySubtext}>
                  Sie haben noch keine privaten Nachrichten erhalten 📬
                </Text>
              </View>
            ) : (
              allMessages.map((message, index) => (
                <TouchableOpacity 
                  key={message.id || index} 
                  style={[dynamicStyles.incidentCard, 
                    { borderLeftColor: colors.secondary }
                  ]}
                  onPress={() => {
                    setSelectedChat(message);
                    setShowAllMessagesModal(false);
                    setShowChatModal(true);
                  }}
                >
                  <View style={[dynamicStyles.incidentIcon, 
                    { backgroundColor: colors.secondary + '20' }
                  ]}>
                    <Ionicons name="person" size={24} color={colors.secondary} />
                  </View>
                  <View style={dynamicStyles.incidentContent}>
                    <Text style={dynamicStyles.incidentTitle}>
                      💬 Von: {message.sender_name || 'Unbekannt'}
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      🕒 {message.created_at ? 
                        new Date(message.created_at).toLocaleString('de-DE') : 
                        'Unbekannte Zeit'
                      }
                    </Text>
                    <Text style={[dynamicStyles.incidentTime, { color: colors.text }]} numberOfLines={3}>
                      "{message.content || 'Keine Nachricht'}"
                    </Text>
                  </View>
                  <View style={dynamicStyles.incidentActions}>
                    <TouchableOpacity 
                      style={[dynamicStyles.mapButton, { backgroundColor: colors.secondary }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        setSelectedChat(message);
                        setShowAllMessagesModal(false);
                        setShowChatModal(true);
                      }}
                    >
                      <Ionicons name="chatbubble" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity 
                      style={[dynamicStyles.deleteButton, { backgroundColor: colors.error }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        Alert.alert(
                          '🗑️ Chat löschen',
                          'Möchten Sie diese Nachricht wirklich löschen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Löschen', 
                              style: 'destructive',
                              onPress: () => {
                                deleteChat(message.id);
                                setShowAllMessagesModal(false);
                              }
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="trash" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* All Incidents Modal */}
      <Modal
        visible={showAllIncidentsModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAllIncidentsModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAllIncidentsModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>
              🚨 Alle Vorfälle ({recentIncidents.length})
            </Text>
            <TouchableOpacity onPress={() => loadData()}>
              <Ionicons name="refresh" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={dynamicStyles.modalContent}>
            {recentIncidents.length === 0 ? (
              <View style={dynamicStyles.emptyState}>
                <Ionicons name="shield-checkmark" size={64} color={colors.primary} style={dynamicStyles.emptyIcon} />
                <Text style={dynamicStyles.emptyText}>Keine aktuellen Vorfälle</Text>
                <Text style={dynamicStyles.emptySubtext}>
                  Derzeit sind keine Vorfälle gemeldet 🛡️
                </Text>
              </View>
            ) : (
              recentIncidents.map((incident, index) => (
                <TouchableOpacity 
                  key={incident.id || index} 
                  style={[dynamicStyles.incidentCard, 
                    { borderLeftColor: getPriorityColor(incident.priority) }
                  ]}
                  onPress={() => {
                    // Bleibe in der Übersicht, zeige nur erweiterte Info
                    setSelectedIncident(incident);
                  }}
                >
                  <View style={[dynamicStyles.incidentIcon, 
                    { backgroundColor: getPriorityColor(incident.priority) + '20' }
                  ]}>
                    <Ionicons name="warning" size={24} color={getPriorityColor(incident.priority)} />
                  </View>
                  <View style={dynamicStyles.incidentContent}>
                    <Text style={dynamicStyles.incidentTitle}>
                      {incident.title}
                    </Text>
                    <Text style={dynamicStyles.incidentTime}>
                      🕒 {incident.created_at ? 
                        new Date(incident.created_at).toLocaleString('de-DE') : 
                        'Unbekannte Zeit'
                      }
                    </Text>
                    <Text style={[dynamicStyles.incidentTime, { color: colors.textMuted }]}>
                      📍 {incident.address || incident.location || 'Unbekannter Ort'}
                    </Text>
                    <Text style={[dynamicStyles.incidentTime, { color: colors.text }]} numberOfLines={2}>
                      📝 {incident.description}
                    </Text>
                  </View>
                  <View style={dynamicStyles.incidentActions}>
                    <TouchableOpacity 
                      style={[dynamicStyles.mapButton, { backgroundColor: colors.secondary }]}
                      onPress={(e) => {
                        e.stopPropagation();
                        setSelectedIncident(incident);
                        // Schließe Übersicht und öffne Vorfall-Details
                        setShowAllIncidentsModal(false);
                        setTimeout(() => {
                          setShowIncidentDetailModal(true);
                        }, 100);
                      }}
                    >
                      <Ionicons name="eye" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Report Details Modal with Status Actions */}
      <Modal
        visible={showReportDetailModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowReportDetailModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.modalHeader}>
            <TouchableOpacity onPress={() => setShowReportDetailModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.modalTitle}>📊 Bericht Details</Text>
            <View style={{ width: 24 }} />
          </View>

          <ScrollView style={dynamicStyles.modalContent} showsVerticalScrollIndicator={false}>
            {selectedReport && (
              <>
                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>📋 Bericht-Information</Text>
                  
                  {/* Report Photo - from images array */}
                  {selectedReport.images && selectedReport.images.length > 0 && (
                    <View style={dynamicStyles.detailRow}>
                      <Text style={dynamicStyles.detailLabel}>📸 Foto:</Text>
                      <View style={dynamicStyles.photoContainer}>
                        <TouchableOpacity 
                          activeOpacity={0.8}
                          onPress={() => {
                            Alert.alert('📸 Foto', 'Foto des Berichts', [
                              { text: 'OK' }
                            ]);
                          }}
                        >
                          <Image 
                            source={{ uri: selectedReport.images[0] }} 
                            style={dynamicStyles.reportPhoto}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  
                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🚨 Titel:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedReport.title || 'Unbenannter Bericht'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>👤 Autor:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedReport.author_name || 'Unbekannt'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📅 Schichtdatum:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedReport.shift_date ? new Date(selectedReport.shift_date).toLocaleDateString('de-DE') : 'Nicht angegeben'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>🕒 Erstellt:</Text>
                    <Text style={dynamicStyles.detailValue}>
                      {selectedReport.created_at ? new Date(selectedReport.created_at).toLocaleString('de-DE') : 'Unbekannt'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📊 Status:</Text>
                    <Text style={[
                      dynamicStyles.detailValue,
                      {
                        color: selectedReport.status === 'draft' ? colors.warning :
                               selectedReport.status === 'in_progress' ? colors.primary :
                               selectedReport.status === 'completed' ? colors.success :
                               selectedReport.status === 'archived' ? colors.textMuted : 
                               colors.text
                      }
                    ]}>
                      {selectedReport.status === 'draft' ? '📝 Entwurf' :
                       selectedReport.status === 'in_progress' ? '⚙️ In Bearbeitung' :
                       selectedReport.status === 'completed' ? '✅ Abgeschlossen' :
                       selectedReport.status === 'archived' ? '📦 Archiviert' :
                       selectedReport.status === 'submitted' ? '📤 Eingereicht' : 
                       selectedReport.status || 'Unbekannt'}
                    </Text>
                  </View>

                  <View style={dynamicStyles.detailRow}>
                    <Text style={dynamicStyles.detailLabel}>📝 Inhalt:</Text>
                    <Text style={[dynamicStyles.detailValue, { marginTop: 8 }]}>
                      {selectedReport.content || 'Kein Inhalt verfügbar'}
                    </Text>
                  </View>
                </View>

                <View style={dynamicStyles.detailCard}>
                  <Text style={dynamicStyles.detailSectionTitle}>🎯 Status-Aktionen</Text>
                  
                  {selectedReport.status !== 'in_progress' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.primary, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '⚙️ Status ändern',
                          `"${selectedReport.title}" auf "IN BEARBEITUNG" setzen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ändern', 
                              onPress: () => updateReportStatus(selectedReport.id, 'in_progress', selectedReport.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="cog" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        ⚙️ IN BEARBEITUNG
                      </Text>
                    </TouchableOpacity>
                  )}

                  {selectedReport.status !== 'completed' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.success, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '✅ Status ändern',
                          `"${selectedReport.title}" auf "ABGESCHLOSSEN" setzen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ändern', 
                              onPress: () => updateReportStatus(selectedReport.id, 'completed', selectedReport.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        ✅ ABGESCHLOSSEN
                      </Text>
                    </TouchableOpacity>
                  )}

                  {selectedReport.status !== 'archived' && (
                    <TouchableOpacity
                      style={[dynamicStyles.actionButton, { backgroundColor: colors.textMuted, marginBottom: 12 }]}
                      onPress={() => {
                        Alert.alert(
                          '📦 Status ändern',
                          `"${selectedReport.title}" auf "ARCHIVIERT" setzen?`,
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Ändern', 
                              onPress: () => updateReportStatus(selectedReport.id, 'archived', selectedReport.title)
                            }
                          ]
                        );
                      }}
                    >
                      <Ionicons name="archive" size={20} color="#FFFFFF" />
                      <Text style={[dynamicStyles.actionButtonText, { color: '#FFFFFF' }]}>
                        📦 ARCHIVIERT
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ height: 40 }} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Vacation Rejection Modal */}
      <Modal
        visible={showRejectionModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowRejectionModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.profileModalOverlay}>
            <View style={dynamicStyles.profileModalContainer}>
              <View style={dynamicStyles.profileModalHeader}>
                <TouchableOpacity 
                  style={dynamicStyles.profileCloseButton}
                  onPress={() => {
                    setShowRejectionModal(false);
                    setRejectionReason('');
                  }}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
                <Text style={dynamicStyles.profileModalTitle}>❌ Urlaubsantrag ablehnen</Text>
                <View style={{ width: 40 }} />
              </View>

              <ScrollView style={dynamicStyles.profileModalContent} showsVerticalScrollIndicator={false}>
                <View style={dynamicStyles.rejectionWarning}>
                  <View style={dynamicStyles.rejectionWarningIcon}>
                    <Ionicons name="warning" size={32} color={colors.error} />
                  </View>
                  <Text style={dynamicStyles.rejectionWarningTitle}>Ablehnungsgrund erforderlich</Text>
                  <Text style={dynamicStyles.rejectionWarningText}>
                    Geben Sie bitte einen nachvollziehbaren Grund für die Ablehnung des Urlaubsantrags an.
                  </Text>
                </View>

                <View style={dynamicStyles.profileFormGroup}>
                  <Text style={dynamicStyles.profileFormLabel}>📝 Grund für Ablehnung *</Text>
                  <TextInput
                    style={[dynamicStyles.profileFormInput, { 
                      height: 120, 
                      textAlignVertical: 'top',
                      paddingTop: 16
                    }]}
                    value={rejectionReason}
                    onChangeText={setRejectionReason}
                    placeholder="z.B. Personalengpass im gewünschten Zeitraum, bereits zu viele Urlaubsanträge genehmigt..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    numberOfLines={5}
                  />
                  <Text style={dynamicStyles.rejectionHint}>
                    💡 Der Grund wird dem Antragsteller mitgeteilt
                  </Text>
                </View>
              </ScrollView>

              <View style={dynamicStyles.rejectionButtonRow}>
                <TouchableOpacity
                  style={[dynamicStyles.rejectionCancelButton]}
                  onPress={() => {
                    setShowRejectionModal(false);
                    setRejectionReason('');
                  }}
                >
                  <Text style={dynamicStyles.rejectionCancelButtonText}>Abbrechen</Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[dynamicStyles.rejectionSubmitButton]}
                  onPress={handleVacationRejection}
                  disabled={!rejectionReason.trim()}
                >
                  <Ionicons name="close-circle" size={20} color="#FFFFFF" />
                  <Text style={dynamicStyles.rejectionSubmitButtonText}>Antrag ablehnen</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Admin Dashboard Modal - Same style as AddUserModal */}
      <Modal 
        visible={showAdminDashboardModal} 
        animationType="slide" 
        onRequestClose={() => setShowAdminDashboardModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.profileModalHeader}>
            <TouchableOpacity 
              style={dynamicStyles.profileCloseButton}
              onPress={() => setShowAdminDashboardModal(false)}
            >
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </TouchableOpacity>
            <Text style={dynamicStyles.profileModalTitle}>⚙️ Admin-Dashboard</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView style={dynamicStyles.profileModalContent} showsVerticalScrollIndicator={false}>
            <View style={dynamicStyles.profileInfoCard}>
              <Text style={dynamicStyles.profileInfoText}>
                
              </Text>
            </View>

            <Text style={dynamicStyles.profileSectionTitle}>👥 Benutzerverwaltung</Text>

            {/* User Management Cards */}
            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                safeModalTransition(
                  () => setShowAdminDashboardModal(false),
                  () => setShowAddUserModal(true)
                );
              }}
            >
              <View style={dynamicStyles.profileActionIcon}>
                <Ionicons name="person-add" size={24} color={colors.success} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>👤 Benutzer hinzufügen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Neue Team-Mitglieder registrieren</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                safeModalTransition(
                  () => setShowAdminDashboardModal(false),
                  () => setShowUserOverviewModal(true),
                  loadUserOverview
                );
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.primary + '20' }]}>
                <Ionicons name="people" size={24} color={colors.primary} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>Benutzerübersicht</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Team-Zuordnungen • Bezirke • Statistiken</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                // Bleibe im Admin Dashboard, öffne Bezirk-Zuordnung Modal
                loadAvailableUsers();
                loadAvailableDistricts();
                setShowDistrictAssignmentModal(true);
              }}
            >
              <View style={dynamicStyles.profileActionIcon}>
                <Ionicons name="location" size={24} color={colors.success} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>👤 Bezirk zuordnen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Benutzer zu Arbeitsbezirken zuweisen</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                // Bleibe im Admin Dashboard, öffne nur das neue Modal
                loadAvailableUsers();
                setShowAddTeamModal(true);
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.warning + '20' }]}>
                <Ionicons name="people-circle" size={24} color={colors.warning} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>👥 Neues Team erstellen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Teams und Patrouillen verwalten</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <Text style={dynamicStyles.profileSectionTitle}>📋 Verwaltung & Berichte</Text>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                // Bleibe im Admin Dashboard, öffne nur das neue Modal
                loadPendingVacations();
                setShowVacationManagementModal(true);
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.secondary + '20' }]}>
                <Ionicons name="calendar" size={24} color={colors.secondary} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>Urlaubsanträge</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Genehmigen • Ablehnen • Verwalten</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* ✅ NEU: Krankmeldungs-Verwaltung */}
            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                // Bleibe im Admin Dashboard, öffne nur das neue Modal
                loadPendingSickLeave();
                setShowSickLeaveManagementModal(true);
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.error + '20' }]}>
                <Ionicons name="medical" size={24} color={colors.error} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>Krankmeldungen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Genehmigen • Ablehnen • Verwalten</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            {/* ✅ NEU: Team zuordnen Button */}
            <TouchableOpacity
              style={dynamicStyles.profileActionCard}
              onPress={() => {
                console.log('👥 Team zuordnen clicked');
                // ✅ FIX: Zuerst Benutzer laden, dann Modal öffnen
                loadAvailableUsers();
                loadTeams(); // ✅ FIX: Teams auch laden
                setShowTeamAssignmentModal(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.primary + '20' }]}>
                <Ionicons name="people" size={24} color={colors.primary} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>👥 Team zuordnen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Benutzer zu Teams zuweisen und Rollen vergeben</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                // Bleibe im Admin Dashboard, öffne nur das neue Modal
                loadUsersByStatus();
                setShowAttendanceModal(true);
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.success + '20' }]}>
                <Ionicons name="checkmark-circle" size={24} color={colors.success} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>👥 Anwesenheitsliste</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Wer ist gerade im Dienst</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                safeModalTransition(
                  () => setShowAdminDashboardModal(false),
                  () => setShowTeamStatusModal(true),
                  loadUsersByStatus
                );
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.error + '20' }]}>
                <Ionicons name="stats-chart" size={24} color={colors.error} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>Gruppenstatus</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>Team-Status • Einsatzbereitschaft • Verwaltung</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <Text style={dynamicStyles.profileSectionTitle}>⚙️ System</Text>

            <TouchableOpacity 
              style={dynamicStyles.profileActionCard}
              activeOpacity={0.8}
              disabled={modalTransitionLock}
              onPress={() => {
                safeModalTransition(
                  () => setShowAdminDashboardModal(false),
                  () => setShowAdminSettingsModal(true)
                );
              }}
            >
              <View style={[dynamicStyles.profileActionIcon, { backgroundColor: colors.textMuted + '20' }]}>
                <Ionicons name="settings" size={24} color={colors.textMuted} />
              </View>
              <View style={dynamicStyles.profileActionContent}>
                <Text style={dynamicStyles.profileActionTitle}>Admin Einstellungen</Text>
                <Text style={dynamicStyles.profileActionSubtitle}>App-Konfiguration verwalten</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Benutzerübersicht Modal - Exact Style like Urlaubsantrag */}
      <Modal
        visible={showUserOverviewModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowUserOverviewModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.shiftModalOverlay}>
            <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
              {/* Modern Header */}
              <View style={dynamicStyles.shiftModernModalHeader}>
                <View style={dynamicStyles.shiftModernModalIconContainer}>
                  <Ionicons name="people" size={28} color={colors.primary} />
                </View>
                <View style={dynamicStyles.shiftModernModalTitleContainer}>
                  <Text style={dynamicStyles.shiftModernModalTitle}>👥 Benutzerübersicht</Text>
                  <Text style={dynamicStyles.shiftModernModalSubtitle}>Team-Zuordnungen • Bezirke • Statistiken</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.shiftModernModalCloseButton}
                  onPress={() => setShowUserOverviewModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView 
                style={dynamicStyles.shiftModernModalContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Benutzer Übersicht - Simple Clean Style like Urlaubsantrag */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>👮 Benutzer-Liste</Text>
                  
                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Gesamt Benutzer</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="people" size={20} color={colors.primary} />
                      <Text style={dynamicStyles.shiftModernInput}>{userOverviewList.length} Benutzer registriert</Text>
                    </View>
                  </View>

                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Im Dienst</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="shield-checkmark" size={20} color={colors.success} />
                      <Text style={dynamicStyles.shiftModernInput}>
                        {userOverviewList.filter(u => u.status === 'Im Dienst').length} Benutzer aktiv
                      </Text>
                    </View>
                  </View>

                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Administratoren</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="shield" size={20} color={colors.warning} />
                      <Text style={dynamicStyles.shiftModernInput}>
                        {userOverviewList.filter(u => u.role === 'admin').length} Admin-Benutzer
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Benutzer Details - Simple List */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>📋 Alle Benutzer</Text>
                  
                  {userOverviewList.length === 0 ? (
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="people-outline" size={20} color={colors.textMuted} />
                      <Text style={[dynamicStyles.shiftModernInput, { color: colors.textMuted }]}>
                        Keine Benutzer gefunden
                      </Text>
                    </View>
                  ) : (
                    userOverviewList.map((user, index) => (
                      <View key={user.id || index}>
                        <View style={dynamicStyles.shiftModernInputContainer}>
                          <Ionicons name={user.role === 'admin' ? 'shield' : 'person'} size={20} color={colors.primary} />
                          <Text style={dynamicStyles.shiftModernInput}>{user.username}</Text>
                        </View>
                        <Text style={dynamicStyles.shiftInputHint}>
                          📧 {user.email} • 🛡️ {user.role || 'Benutzer'} • 📱 {user.phone || 'Keine Nummer'}
                        </Text>
                        <Text style={[dynamicStyles.shiftInputHint, { marginTop: 4, marginBottom: 16 }]}>
                          🏢 {user.department || 'Keine Abteilung'} • 👥 {user.patrol_team || 'Kein Team'}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>

              {/* Modern Action Buttons */}
              <View style={dynamicStyles.shiftModernModalActions}>
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.textMuted + '20' }]}
                  onPress={() => setShowUserOverviewModal(false)}
                >
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: colors.textMuted }]}>
                    Schließen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.primary }]}
                  onPress={() => {
                    setShowUserOverviewModal(false);
                    setTimeout(() => setShowAddUserModal(true), 100);
                  }}
                >
                  <Ionicons name="person-add" size={18} color="#FFFFFF" />
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 8 }]}>
                    Neuer Benutzer
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Urlaubsanträge Verwaltung Modal - Exact Style like Urlaubsantrag */}
      <Modal
        visible={showVacationManagementModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowVacationManagementModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.shiftModalOverlay}>
            <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
              {/* Modern Header */}
              <View style={dynamicStyles.shiftModernModalHeader}>
                <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.secondary + '20' }]}>
                  <Ionicons name="calendar" size={28} color={colors.secondary} />
                </View>
                <View style={dynamicStyles.shiftModernModalTitleContainer}>
                  <Text style={dynamicStyles.shiftModernModalTitle}>📅 Urlaubsanträge</Text>
                  <Text style={dynamicStyles.shiftModernModalSubtitle}>Genehmigen • Ablehnen • Verwalten</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.shiftModernModalCloseButton}
                  onPress={() => setShowVacationManagementModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView 
                style={dynamicStyles.shiftModernModalContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Vacation Status Overview */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>📊 Urlaubsanträge Status</Text>
                  
                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Ausstehende Anträge</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="clock-outline" size={20} color={colors.warning} />
                      <Text style={dynamicStyles.shiftModernInput}>{pendingVacations.length} Anträge warten auf Bearbeitung</Text>
                    </View>
                  </View>
                </View>

                {/* Pending Vacations List */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>⏳ Ausstehende Anträge</Text>
                  
                  {pendingVacations.length === 0 ? (
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="calendar-outline" size={20} color={colors.textMuted} />
                      <Text style={[dynamicStyles.shiftModernInput, { color: colors.textMuted }]}>
                        Keine Urlaubsanträge vorhanden
                      </Text>
                    </View>
                  ) : (
                    pendingVacations.slice(0, 3).map((vacation, index) => (
                      <View key={vacation.id || index}>
                        <View>
                          <Text style={dynamicStyles.shiftModernInputLabel}>{vacation.user_name}</Text>
                          <View style={dynamicStyles.shiftModernInputContainer}>
                            <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                            <Text style={dynamicStyles.shiftModernInput}>
                              {vacation.start_date} bis {vacation.end_date}
                            </Text>
                          </View>
                          <Text style={dynamicStyles.shiftInputHint}>
                            📝 Grund: {vacation.reason}
                          </Text>
                          {vacation.approved_at && (
                            <Text style={[dynamicStyles.shiftInputHint, { color: colors.textMuted, marginTop: 4 }]}>
                              📅 Bearbeitet: {new Date(vacation.approved_at).toLocaleDateString('de-DE', { 
                                year: 'numeric', 
                                month: '2-digit', 
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                              {vacation.status === 'approved' ? ' ✅ Genehmigt' : vacation.status === 'rejected' ? ' ❌ Abgelehnt' : ''}
                            </Text>
                          )}
                        </View>
                        
                        {vacation.status === 'pending' && (
                          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 20 }}>
                            <TouchableOpacity 
                              style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.success, flex: 1, marginHorizontal: 0 }]}
                              onPress={() => handleVacationApproval(vacation.id, 'approve')}
                            >
                              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                              <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 6 }]}>Genehmigen</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                              style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.error, flex: 1, marginHorizontal: 0 }]}
                              onPress={() => {
                                setRejectionVacationId(vacation.id);
                                setShowRejectionModal(true);
                              }}
                            >
                              <Ionicons name="close" size={16} color="#FFFFFF" />
                              <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 6 }]}>Ablehnen</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>

              {/* Modern Action Buttons */}
              <View style={dynamicStyles.shiftModernModalActions}>
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.textMuted + '20' }]}
                  onPress={() => setShowVacationManagementModal(false)}
                >
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: colors.textMuted }]}>
                    Schließen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.primary }]}
                  onPress={() => loadPendingVacations()}
                >
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 8 }]}>
                    Aktualisieren
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ✅ DISTRICT ASSIGNMENT MODAL - FEHLTE KOMPLETT! */}
      <Modal
        visible={showDistrictAssignmentModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDistrictAssignmentModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={{ 
            flex: 1, 
            backgroundColor: 'rgba(0,0,0,0.5)', 
            justifyContent: 'center', 
            alignItems: 'center' 
          }}>
            <View style={{
              backgroundColor: colors.surface,
              borderRadius: 16,
              padding: 24,
              margin: 20,
              width: '90%',
              maxHeight: '80%',
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 8
            }}>
              
              {/* Header */}
              <View style={{ 
                flexDirection: 'row', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                marginBottom: 20,
                paddingBottom: 16,
                borderBottomWidth: 1,
                borderBottomColor: colors.border
              }}>
                <Text style={{
                  fontSize: 20,
                  fontWeight: 'bold',
                  color: colors.text
                }}>
                  🗺️ Bezirk zuordnen
                </Text>
                <TouchableOpacity
                  onPress={() => setShowDistrictAssignmentModal(false)}
                  style={{
                    padding: 8,
                    backgroundColor: colors.card,
                    borderRadius: 8
                  }}
                >
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Benutzer-Auswahl - MODERNES DESIGN */}
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: colors.text,
                  marginBottom: 12
                }}>
                  👤 Benutzer auswählen:
                </Text>
                
                {/* ✅ MODERNES SCROLL-DESIGN */}
                <View style={{ 
                  height: 120, 
                  marginBottom: 20,
                  backgroundColor: colors.background,
                  borderRadius: 16,
                  padding: 4,
                  borderWidth: 1,
                  borderColor: colors.border + '60',
                  // Moderner Schatten
                  shadowColor: colors.shadow,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.1,
                  shadowRadius: 12,
                  elevation: 6
                }}>
                  <ScrollView 
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ 
                      paddingHorizontal: 8, 
                      paddingVertical: 8,
                      alignItems: 'center'
                    }}
                    decelerationRate="fast"
                    snapToInterval={136} // Snap zu Benutzer-Karten (120px + 16px margin)
                    snapToAlignment="center"
                    bounces={true}
                    pagingEnabled={false}
                    style={{ flex: 1 }}
                  >
                    {availableUsers.map((user, index) => (
                      <TouchableOpacity
                        key={user.id}
                        onPress={() => {
                          setSelectedUser(user);
                          console.log('👤 Benutzer ausgewählt:', user.username);
                        }}
                        style={{
                          // ✅ MODERNES CARD-DESIGN
                          backgroundColor: selectedUser?.id === user.id ? colors.primary : colors.surface,
                          padding: 16,
                          marginHorizontal: 8,
                          borderRadius: 16,
                          width: 120,
                          alignItems: 'center',
                          borderWidth: selectedUser?.id === user.id ? 3 : 1,
                          borderColor: selectedUser?.id === user.id ? colors.primary : colors.border + '40',
                          minHeight: 100,
                          justifyContent: 'center',
                          // Moderner Schatten und Elevation
                          shadowColor: selectedUser?.id === user.id ? colors.primary : colors.shadow,
                          shadowOffset: { width: 0, height: selectedUser?.id === user.id ? 6 : 2 },
                          shadowOpacity: selectedUser?.id === user.id ? 0.3 : 0.1,
                          shadowRadius: selectedUser?.id === user.id ? 8 : 4,
                          elevation: selectedUser?.id === user.id ? 8 : 3,
                          // ✅ Moderne Transformationen
                          transform: selectedUser?.id === user.id ? [{ scale: 1.05 }] : [{ scale: 1 }],
                          // ✅ Gradient-ähnlicher Effekt durch Overlay
                          position: 'relative'
                        }}
                        activeOpacity={0.7}
                      >
                        {/* ✅ Moderner Selektions-Indikator */}
                        {selectedUser?.id === user.id && (
                          <View style={{
                            position: 'absolute',
                            top: -2,
                            right: -2,
                            backgroundColor: colors.success,
                            borderRadius: 12,
                            width: 24,
                            height: 24,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 2,
                            borderColor: colors.surface,
                            zIndex: 10
                          }}>
                            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                          </View>
                        )}
                        
                        <Text style={{
                          color: selectedUser?.id === user.id ? '#FFFFFF' : colors.text,
                          fontWeight: '700',
                          fontSize: 14,
                          textAlign: 'center',
                          marginBottom: 6
                        }}>
                          {user.username}
                        </Text>
                        <Text style={{
                          color: selectedUser?.id === user.id ? 'rgba(255,255,255,0.9)' : colors.textMuted,
                          fontSize: 11,
                          textAlign: 'center',
                          fontWeight: '500',
                          backgroundColor: selectedUser?.id === user.id ? 'rgba(255,255,255,0.2)' : colors.card + '80',
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 8,
                          overflow: 'hidden'
                        }}>
                          {user.assigned_district || 'Kein Bezirk'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    
                    {/* ✅ Moderne Scroll-Indikatoren */}
                    {availableUsers.length > 2 && (
                      <>
                        <View style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: 20,
                          backgroundColor: `linear-gradient(90deg, ${colors.background} 0%, transparent 100%)`,
                          zIndex: 5,
                          borderTopLeftRadius: 16,
                          borderBottomLeftRadius: 16
                        }} />
                        <View style={{
                          position: 'absolute',
                          right: 0,
                          top: 0,
                          bottom: 0,
                          width: 20,
                          backgroundColor: `linear-gradient(270deg, ${colors.background} 0%, transparent 100%)`,
                          zIndex: 5,
                          borderTopRightRadius: 16,
                          borderBottomRightRadius: 16
                        }} />
                      </>
                    )}
                  </ScrollView>
                  
                  {/* ✅ Moderner Scroll-Indikator unten */}
                  <View style={{
                    flexDirection: 'row',
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginTop: 8,
                    height: 4
                  }}>
                    {availableUsers.map((_, index) => (
                      <View
                        key={index}
                        style={{
                          width: selectedUser && availableUsers.findIndex(u => u.id === selectedUser.id) === index ? 12 : 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: selectedUser && availableUsers.findIndex(u => u.id === selectedUser.id) === index ? colors.primary : colors.border,
                          marginHorizontal: 2
                        }}
                      />
                    ))}
                  </View>
                </View>

                {/* Bezirk-Auswahl */}
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: colors.text,
                  marginBottom: 12
                }}>
                  🗺️ Bezirk auswählen:
                </Text>
                
                {[
                  { id: 'innenstadt', name: 'Innenstadt', description: 'Stadtzentrum und Geschäftsviertel' },
                  { id: 'nord', name: 'Nord', description: 'Nördliche Stadtbezirke' },
                  { id: 'sued', name: 'Süd', description: 'Südliche Stadtbezirke' },
                  { id: 'ost', name: 'Ost', description: 'Östliche Stadtbezirke' },
                  { id: 'west', name: 'West', description: 'Westliche Stadtbezirke' },
                  { id: 'industriegebiet', name: 'Industriegebiet', description: 'Industrielle Bereiche' },
                  { id: 'wohngebiet', name: 'Wohngebiet', description: 'Wohngebiete und Siedlungen' },
                  { id: 'zentrum', name: 'Zentrum', description: 'Zentraler Bereich' }
                ].map((district) => (
                  <TouchableOpacity
                    key={district.id}
                    onPress={() => setSelectedDistrict(district.id)}
                    style={{
                      backgroundColor: selectedDistrict === district.id ? colors.primary + '20' : colors.card,
                      padding: 16,
                      marginVertical: 4,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: selectedDistrict === district.id ? colors.primary : colors.border,
                      flexDirection: 'row',
                      alignItems: 'center'
                    }}
                  >
                    <Ionicons 
                      name={selectedDistrict === district.id ? "radio-button-on" : "radio-button-off"} 
                      size={20} 
                      color={selectedDistrict === district.id ? colors.primary : colors.textMuted} 
                    />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={{
                        color: colors.text,
                        fontWeight: '600',
                        fontSize: 16
                      }}>
                        {district.name}
                      </Text>
                      <Text style={{
                        color: colors.textMuted,
                        fontSize: 14,
                        marginTop: 2
                      }}>
                        {district.description}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}

                {/* Aktuelle Zuordnung anzeigen */}
                {selectedUser && (
                  <View style={{
                    backgroundColor: colors.warning + '20',
                    padding: 16,
                    marginTop: 16,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.warning
                  }}>
                    <Text style={{
                      color: colors.text,
                      fontWeight: '600',
                      marginBottom: 8
                    }}>
                      📋 Aktuelle Zuordnung:
                    </Text>
                    <Text style={{
                      color: colors.textSecondary,
                      fontSize: 14
                    }}>
                      <Text style={{ fontWeight: '600' }}>{selectedUser.username}</Text> ist aktuell dem Bezirk{' '}
                      <Text style={{ fontWeight: '600', color: colors.warning }}>
                        "{selectedUser.assigned_district || 'Nicht zugewiesen'}"
                      </Text> zugeordnet.
                    </Text>
                  </View>
                )}

              </ScrollView>

              {/* Action Buttons */}
              <View style={{ 
                flexDirection: 'row', 
                marginTop: 20,
                paddingTop: 16,
                borderTopWidth: 1,
                borderTopColor: colors.border
              }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: colors.textMuted + '20',
                    paddingVertical: 14,
                    paddingHorizontal: 20,
                    borderRadius: 12,
                    marginRight: 8,
                    alignItems: 'center'
                  }}
                  onPress={() => setShowDistrictAssignmentModal(false)}
                >
                  <Text style={{
                    color: colors.textMuted,
                    fontWeight: '600',
                    fontSize: 16
                  }}>
                    Abbrechen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: selectedUser && selectedDistrict ? colors.primary : colors.textMuted + '40',
                    paddingVertical: 16,
                    paddingHorizontal: 20,
                    borderRadius: 12,
                    marginLeft: 8,
                    alignItems: 'center',
                    // ✅ Mobile Touch-Optimierung
                    minHeight: 50
                  }}
                  onPress={async () => {
                    if (!selectedUser || !selectedDistrict) {
                      Alert.alert('⚠️ Fehler', 'Bitte wählen Sie einen Benutzer und einen Bezirk aus.');
                      return;
                    }
                    
                    try {
                      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
                      
                      await axios.put(`${API_URL}/api/admin/users/${selectedUser.id}/assign`, {
                        assigned_district: selectedDistrict
                      }, config);
                      
                      Alert.alert('✅ Erfolg', `${selectedUser.username} wurde erfolgreich dem Bezirk "${selectedDistrict}" zugeordnet!`);
                      
                      // Modal schließen und Daten neu laden
                      setShowDistrictAssignmentModal(false);
                      setSelectedUser(null);
                      setSelectedDistrict(null);
                      
                      // ✅ FIX: User-Liste UND Übersicht-Daten sofort aktualisieren
                      await loadUsersByStatus();
                      await loadAvailableUsers();
                      
                      // ✅ FIX: Wenn der zugeordnete Benutzer der aktuelle Benutzer ist, 
                      // dann profileData und user-Kontext sofort aktualisieren
                      if (selectedUser.id === user?.id) {
                        // User-Profil neu laden
                        try {
                          const userResponse = await axios.get(`${API_URL}/api/auth/profile`, config);
                          console.log('🔄 User-Profil nach Bezirks-Zuordnung neu geladen:', userResponse.data);
                          
                          await updateUser(userResponse.data);
                          
                          // ✅ CRITICAL FIX: profileData sofort mit Backend-Daten synchronisieren
                          const updatedProfileData = {
                            username: userResponse.data.username || '',
                            phone: userResponse.data.phone || '',
                            service_number: userResponse.data.service_number || '',
                            rank: userResponse.data.rank || '',
                            department: userResponse.data.department || '',
                            photo: userResponse.data.photo || '',
                            notification_sound: userResponse.data.notification_sound || 'default',
                            vibration_pattern: userResponse.data.vibration_pattern || 'standard',
                            battery_saver_mode: userResponse.data.battery_saver_mode || false,
                            check_in_interval: userResponse.data.check_in_interval || 30,
                            // ✅ WICHTIGSTER FIX: assigned_district SOFORT aktualisieren
                            assigned_district: userResponse.data.assigned_district || selectedDistrict,
                            patrol_team: userResponse.data.patrol_team || ''
                          };
                          
                          setProfileData(updatedProfileData);
                          console.log('✅ profileData sofort aktualisiert:', updatedProfileData);
                          console.log('✅ Neuer assigned_district:', updatedProfileData.assigned_district);
                          
                          // ✅ EXTRA FIX: Auch localStorage/AsyncStorage aktualisieren falls verwendet
                          try {
                            if (typeof Storage !== 'undefined') {
                              localStorage.setItem('user_profile', JSON.stringify(updatedProfileData));
                              console.log('✅ LocalStorage aktualisiert');
                            }
                          } catch (storageError) {
                            console.log('⚠️ LocalStorage nicht verfügbar:', storageError);
                          }
                          
                        } catch (error) {
                          console.error('❌ Fehler beim Aktualisieren des eigenen Profils:', error);
                          
                          // ✅ FALLBACK: Wenn Backend-Call fehlschlägt, wenigstens lokale Daten aktualisieren
                          setProfileData(prev => ({
                            ...prev,
                            assigned_district: selectedDistrict
                          }));
                          console.log('✅ Fallback: profileData lokal aktualisiert mit:', selectedDistrict);
                        }
                      }
                      
                      // ✅ FIX: Auch Übersicht-Daten neu laden für sofortige Anzeige-Updates
                      await loadData();
                      
                    } catch (error) {
                      console.error('❌ District assignment error:', error);
                      Alert.alert('❌ Fehler', 'Bezirks-Zuordnung fehlgeschlagen: ' + (error.response?.data?.detail || error.message));
                    }
                  }}
                  disabled={!selectedUser || !selectedDistrict}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                    <Text style={{
                      color: '#FFFFFF',
                      fontWeight: '600',
                      fontSize: 16,
                      marginLeft: 8
                    }}>
                      Zuordnen
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ✅ MEIN BEZIRK DETAIL MODAL - MOBILE OPTIMIERT */}
      <Modal
        visible={showDistrictDetailModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDistrictDetailModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={{ 
            flex: 1, 
            backgroundColor: 'rgba(0,0,0,0.5)', 
            justifyContent: 'center', 
            alignItems: 'center' 
          }}>
            <View style={{
              backgroundColor: colors.surface,
              borderRadius: 20,
              padding: 24,
              margin: 16,
              width: '92%',
              maxHeight: '85%',
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.3,
              shadowRadius: 12,
              elevation: 12
            }}>
              
              {/* Header */}
              <View style={{ 
                flexDirection: 'row', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                marginBottom: 24,
                paddingBottom: 16,
                borderBottomWidth: 1,
                borderBottomColor: colors.border
              }}>
                <Text style={{
                  fontSize: 22,
                  fontWeight: 'bold',
                  color: colors.text,
                  flex: 1
                }}>
                  🗺️ Mein Arbeitsbezirk
                </Text>
                <TouchableOpacity
                  onPress={() => setShowDistrictDetailModal(false)}
                  style={{
                    padding: 12,
                    backgroundColor: colors.card,
                    borderRadius: 12,
                    // ✅ Mobile Touch-Optimierung
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                
                {/* Status-Banner */}
                <View style={{
                  backgroundColor: (profileData.assigned_district || user?.assigned_district) ? colors.success + '20' : colors.warning + '20',
                  borderColor: (profileData.assigned_district || user?.assigned_district) ? colors.success : colors.warning,
                  borderWidth: 2,
                  borderRadius: 16,
                  padding: 20,
                  marginBottom: 24,
                  alignItems: 'center'
                }}>
                  <Ionicons 
                    name={(profileData.assigned_district || user?.assigned_district) ? "checkmark-circle" : "warning"} 
                    size={48} 
                    color={(profileData.assigned_district || user?.assigned_district) ? colors.success : colors.warning}
                    style={{ marginBottom: 12 }}
                  />
                  <Text style={{
                    fontSize: 18,
                    fontWeight: 'bold',
                    color: colors.text,
                    textAlign: 'center',
                    marginBottom: 8
                  }}>
                    {(profileData.assigned_district || user?.assigned_district) ? 
                      `Zugewiesen: ${profileData.assigned_district || user?.assigned_district}` :
                      'Kein Bezirk zugewiesen'
                    }
                  </Text>
                  <Text style={{
                    fontSize: 14,
                    color: colors.textSecondary,
                    textAlign: 'center'
                  }}>
                    {(profileData.assigned_district || user?.assigned_district) ? 
                      'Sie sind einem Arbeitsbezirk zugeordnet' :
                      'Bitte wenden Sie sich an Ihren Administrator'
                    }
                  </Text>
                </View>

                {/* Detail-Karten */}
                <View style={{ gap: 16 }}>
                  
                  {/* Bezirks-Info - nur anzeigen wenn Bezirk zugewiesen */}
                  {(profileData.assigned_district || user?.assigned_district) && (
                    <View style={{
                      backgroundColor: colors.card,
                      borderRadius: 16,
                      padding: 20,
                      borderWidth: 1,
                      borderColor: colors.border
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                        <Ionicons name="location" size={24} color={colors.primary} />
                        <Text style={{
                          fontSize: 18,
                          fontWeight: 'bold',
                          color: colors.text,
                          marginLeft: 12
                        }}>
                          Bezirks-Information
                        </Text>
                      </View>
                      
                      <View style={{ gap: 12 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Zugewiesener Bezirk:</Text>
                          <Text style={{ color: colors.text, fontWeight: '600' }}>
                            {profileData.assigned_district || user?.assigned_district}
                          </Text>
                        </View>
                        
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Arbeitsgebiet:</Text>
                          <Text style={{ color: colors.text, fontWeight: '600' }}>
                            {user?.district_area || 'Standard-Bereich'}
                          </Text>
                        </View>
                        
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Zugewiesen seit:</Text>
                          <Text style={{ color: colors.text, fontWeight: '600' }}>
                            {user?.district_assigned_date || user?.created_at || new Date().toLocaleDateString('de-DE')}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Benutzer-Info */}
                  <View style={{
                    backgroundColor: colors.card,
                    borderRadius: 16,
                    padding: 20,
                    borderWidth: 1,
                    borderColor: colors.border
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                      <Ionicons name="person" size={24} color={colors.primary} />
                      <Text style={{
                        fontSize: 18,
                        fontWeight: 'bold',
                        color: colors.text,
                        marginLeft: 12
                      }}>
                        Meine Daten
                      </Text>
                    </View>
                    
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Name:</Text>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {user?.username || 'Nicht verfügbar'}
                        </Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Dienstnummer:</Text>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {user?.service_number || 'Nicht verfügbar'}
                        </Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Rang:</Text>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {user?.rank || 'Nicht verfügbar'}
                        </Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Abteilung:</Text>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {user?.department || 'Nicht verfügbar'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Kontakt-Info */}
                  <View style={{
                    backgroundColor: colors.card,
                    borderRadius: 16,
                    padding: 20,
                    borderWidth: 1,
                    borderColor: colors.border
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                      <Ionicons name="call" size={24} color={colors.primary} />
                      <Text style={{
                        fontSize: 18,
                        fontWeight: 'bold',
                        color: colors.text,
                        marginLeft: 12
                      }}>
                        Kontakt-Information
                      </Text>
                    </View>
                    
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Telefon:</Text>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {user?.phone || 'Nicht verfügbar'}
                        </Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Status:</Text>
                        <Text style={{ color: colors.success, fontWeight: '600' }}>
                          {user?.status || 'Im Dienst'}
                        </Text>
                      </View>
                    </View>
                  </View>

                </View>
              </ScrollView>

              {/* ✅ NEU: Team-Status-Verwaltung nur für Teamleiter */}
              {user?.team_role === 'leader' && (
                <View style={{
                  backgroundColor: colors.card,
                  borderRadius: 16,
                  padding: 20,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginTop: 16,
                  marginBottom: 16
                }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                    <Ionicons name="settings" size={24} color={colors.primary} />
                    <Text style={{
                      fontSize: 18,
                      fontWeight: 'bold',
                      color: colors.text,
                      marginLeft: 12
                    }}>
                      Team-Status verwalten
                    </Text>
                  </View>
                  
                  <Text style={{
                    fontSize: 14,
                    color: colors.textMuted,
                    marginBottom: 16,
                    lineHeight: 20
                  }}>
                    Als Teamleiter können Sie den Status Ihres Teams ändern:
                  </Text>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        backgroundColor: colors.success + '20',
                        borderColor: colors.success,
                        borderWidth: 1,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        borderRadius: 12,
                        alignItems: 'center'
                      }}
                      onPress={() => {
                        Alert.alert(
                          '✅ Team-Status ändern',
                          'Team-Status auf "Einsatzbereit" setzen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Bestätigen', 
                              onPress: () => updateTeamStatus(user?.patrol_team, 'Einsatzbereit')
                            }
                          ]
                        );
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                      <Text style={{
                        color: colors.success,
                        fontWeight: '600',
                        fontSize: 14,
                        marginTop: 4
                      }}>
                        Einsatzbereit
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{
                        flex: 1,
                        backgroundColor: colors.warning + '20',
                        borderColor: colors.warning,
                        borderWidth: 1,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        borderRadius: 12,
                        alignItems: 'center'
                      }}
                      onPress={() => {
                        Alert.alert(
                          '⚠️ Team-Status ändern',
                          'Team-Status auf "Im Einsatz" setzen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Bestätigen', 
                              onPress: () => updateTeamStatus(user?.patrol_team, 'Im Einsatz')
                            }
                          ]
                        );
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="time" size={20} color={colors.warning} />
                      <Text style={{
                        color: colors.warning,
                        fontWeight: '600',
                        fontSize: 14,
                        marginTop: 4
                      }}>
                        Im Einsatz
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{
                        flex: 1,
                        backgroundColor: colors.error + '20',
                        borderColor: colors.error,
                        borderWidth: 1,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        borderRadius: 12,
                        alignItems: 'center'
                      }}
                      onPress={() => {
                        Alert.alert(
                          '🚫 Team-Status ändern',
                          'Team-Status auf "Nicht verfügbar" setzen?',
                          [
                            { text: 'Abbrechen', style: 'cancel' },
                            { 
                              text: 'Bestätigen', 
                              onPress: () => updateTeamStatus(user?.patrol_team, 'Nicht verfügbar')
                            }
                          ]
                        );
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="close-circle" size={20} color={colors.error} />
                      <Text style={{
                        color: colors.error,
                        fontWeight: '600',
                        fontSize: 14,
                        marginTop: 4
                      }}>
                        Nicht verfügbar
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Action Button */}
              <TouchableOpacity
                style={{
                  backgroundColor: colors.primary,
                  paddingVertical: 16,
                  paddingHorizontal: 24,
                  borderRadius: 16,
                  marginTop: 20,
                  alignItems: 'center',
                  // ✅ Mobile Touch-Optimierung
                  minHeight: 54
                }}
                onPress={() => setShowDistrictDetailModal(false)}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text style={{
                    color: '#FFFFFF',
                    fontWeight: '600',
                    fontSize: 16,
                    marginLeft: 8
                  }}>
                    Verstanden
                  </Text>
                </View>
              </TouchableOpacity>

            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ✅ TEAM DETAIL MODAL - ZEIGT TEAM-MEMBER AN */}
      <Modal
        visible={showTeamDetailModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowTeamDetailModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={{ 
            flex: 1, 
            backgroundColor: 'rgba(0,0,0,0.5)', 
            justifyContent: 'center', 
            alignItems: 'center' 
          }}>
            <View style={{
              backgroundColor: colors.surface,
              borderRadius: 20,
              padding: 24,
              margin: 16,
              width: '92%',
              maxHeight: '85%',
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.3,
              shadowRadius: 12,
              elevation: 12
            }}>
              
              {/* Header */}
              <View style={{ 
                flexDirection: 'row', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                marginBottom: 24,
                paddingBottom: 16,
                borderBottomWidth: 1,
                borderBottomColor: colors.border
              }}>
                <Text style={{
                  fontSize: 22,
                  fontWeight: 'bold',
                  color: colors.text,
                  flex: 1
                }}>
                  👥 Mein Team
                </Text>
                <TouchableOpacity
                  onPress={() => setShowTeamDetailModal(false)}
                  style={{
                    padding: 12,
                    backgroundColor: colors.card,
                    borderRadius: 12,
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                
                {/* Team-Status-Banner */}
                <View style={{
                  backgroundColor: (profileData.patrol_team || user?.patrol_team) ? colors.success + '20' : colors.warning + '20',
                  borderColor: (profileData.patrol_team || user?.patrol_team) ? colors.success : colors.warning,
                  borderWidth: 2,
                  borderRadius: 16,
                  padding: 20,
                  marginBottom: 24,
                  alignItems: 'center'
                }}>
                  <Ionicons 
                    name={(profileData.patrol_team || user?.patrol_team) ? "people" : "warning"} 
                    size={48} 
                    color={(profileData.patrol_team || user?.patrol_team) ? colors.success : colors.warning}
                    style={{ marginBottom: 12 }}
                  />
                  <Text style={{
                    fontSize: 18,
                    fontWeight: 'bold',
                    color: colors.text,
                    textAlign: 'center',
                    marginBottom: 8
                  }}>
                    {(profileData.patrol_team || user?.patrol_team) ? 
                      `Team: ${profileData.patrol_team || user?.patrol_team}` :
                      'Kein Team zugewiesen'
                    }
                  </Text>
                  <Text style={{
                    fontSize: 14,
                    color: colors.textSecondary,
                    textAlign: 'center'
                  }}>
                    {(profileData.patrol_team || user?.patrol_team) ? 
                      'Sie sind einem Team zugeordnet' :
                      'Bitte wenden Sie sich an Ihren Administrator'
                    }
                  </Text>
                </View>

                {/* Team-Member-Liste */}
                {(profileData.patrol_team || user?.patrol_team) && (
                  <View style={{
                    backgroundColor: colors.card,
                    borderRadius: 16,
                    padding: 20,
                    borderWidth: 1,
                    borderColor: colors.border,
                    marginBottom: 16
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                      <Ionicons name="people" size={24} color={colors.primary} />
                      <Text style={{
                        fontSize: 18,
                        fontWeight: 'bold',
                        color: colors.text,
                        marginLeft: 12
                      }}>
                        Team-Mitglieder
                      </Text>
                    </View>

                    {/* ✅ FIX: Team-Member aus usersByStatus laden */}
                    {Object.values(usersByStatus).flat().filter(u => u.patrol_team === (profileData.patrol_team || user?.patrol_team)).length > 0 ? (
                      <View style={{ gap: 12 }}>
                        {Object.values(usersByStatus).flat()
                          .filter(u => u.patrol_team === (profileData.patrol_team || user?.patrol_team))
                          .map((teamMember, index) => (
                            <View key={teamMember.id || index} style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              padding: 12,
                              backgroundColor: teamMember.id === user?.id ? colors.primary + '20' : colors.surface,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: teamMember.id === user?.id ? colors.primary : colors.border + '40'
                            }}>
                              <View style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                                backgroundColor: colors.primary,
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginRight: 12
                              }}>
                                <Text style={{
                                  color: '#FFFFFF',
                                  fontWeight: 'bold',
                                  fontSize: 16
                                }}>
                                  {teamMember.username?.charAt(0).toUpperCase() || '?'}
                                </Text>
                              </View>
                              
                              <View style={{ flex: 1 }}>
                                <Text style={{
                                  fontSize: 16,
                                  fontWeight: '600',
                                  color: colors.text
                                }}>
                                  {teamMember.username}
                                  {teamMember.id === user?.id && ' (Sie)'}
                                </Text>
                                <Text style={{
                                  fontSize: 14,
                                  color: colors.textMuted
                                }}>
                                  {teamMember.rank || 'Kein Rang'} • {teamMember.department || 'Keine Abteilung'}
                                </Text>
                              </View>
                              
                              <View style={{
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 8,
                                backgroundColor: teamMember.status === 'Im Dienst' ? colors.success + '20' : colors.warning + '20'
                              }}>
                                <Text style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: teamMember.status === 'Im Dienst' ? colors.success : colors.warning
                                }}>
                                  {teamMember.status || 'Unbekannt'}
                                </Text>
                              </View>
                            </View>
                          ))
                        }
                      </View>
                    ) : (
                      <View style={{
                        padding: 20,
                        alignItems: 'center'
                      }}>
                        <Ionicons name="people-outline" size={48} color={colors.textMuted} />
                        <Text style={{
                          fontSize: 16,
                          color: colors.textMuted,
                          marginTop: 12,
                          textAlign: 'center'
                        }}>
                          Keine Team-Mitglieder gefunden
                        </Text>
                        <Text style={{
                          fontSize: 14,
                          color: colors.textMuted,
                          marginTop: 4,
                          textAlign: 'center'
                        }}>
                          Das Team wird möglicherweise noch zusammengestellt
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Team-Info-Karte */}
                <View style={{
                  backgroundColor: colors.card,
                  borderRadius: 16,
                  padding: 20,
                  borderWidth: 1,
                  borderColor: colors.border
                }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                    <Ionicons name="information-circle" size={24} color={colors.primary} />
                    <Text style={{
                      fontSize: 18,
                      fontWeight: 'bold',
                      color: colors.text,
                      marginLeft: 12
                    }}>
                      Team-Information
                    </Text>
                  </View>
                  
                  <View style={{ gap: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Team-Name:</Text>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>
{(profileData.patrol_team || user?.patrol_team) ? (profileData.patrol_team || user?.patrol_team) : null}
                      </Text>
                    </View>
                    
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Meine Rolle:</Text>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>
                        {user?.team_role || 'Teammitglied'}
                      </Text>
                    </View>
                    
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Einsatzgebiet:</Text>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>
                        {(profileData.assigned_district || user?.assigned_district) || null}
                      </Text>
                    </View>
                    
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: colors.textMuted, fontWeight: '500' }}>Team-Status:</Text>
                      <Text style={{ color: colors.success, fontWeight: '600' }}>
                        {(profileData.patrol_team || user?.patrol_team) ? 'Aktiv' : 'Inaktiv'}
                      </Text>
                    </View>
                  </View>
                </View>

              </ScrollView>

              {/* Action Button */}
              <TouchableOpacity
                style={{
                  backgroundColor: colors.primary,
                  paddingVertical: 16,
                  paddingHorizontal: 24,
                  borderRadius: 16,
                  marginTop: 20,
                  alignItems: 'center',
                  minHeight: 54
                }}
                onPress={() => setShowTeamDetailModal(false)}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text style={{
                    color: '#FFFFFF',
                    fontWeight: '600',
                    fontSize: 16,
                    marginLeft: 8
                  }}>
                    Verstanden
                  </Text>
                </View>
              </TouchableOpacity>

            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Anwesenheitsliste Modal - Exact Style like Urlaubsantrag */}
      <Modal
        visible={showAttendanceModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAttendanceModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.shiftModalOverlay}>
            <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
              {/* Modern Header */}
              <View style={dynamicStyles.shiftModernModalHeader}>
                <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.success + '20' }]}>
                  <Ionicons name="checkmark-circle" size={28} color={colors.success} />
                </View>
                <View style={dynamicStyles.shiftModernModalTitleContainer}>
                  <Text style={dynamicStyles.shiftModernModalTitle}>👥 Anwesenheitsliste</Text>
                  <Text style={dynamicStyles.shiftModernModalSubtitle}>Wer ist gerade im Dienst</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.shiftModernModalCloseButton}
                  onPress={() => setShowAttendanceModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView 
                style={dynamicStyles.shiftModernModalContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Attendance Overview */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>📊 Anwesenheits-Status</Text>
                  
                  {Object.entries(usersByStatus).map(([status, users]) => (
                    users.length > 0 && (
                      <View key={status}>
                        <Text style={dynamicStyles.shiftModernInputLabel}>
                          {status === 'Im Dienst' ? '✅' : 
                           status === 'Pause' ? '⏸️' : 
                           status === 'Einsatz' ? '🚨' : '👤'} {status}
                        </Text>
                        <View style={dynamicStyles.shiftModernInputContainer}>
                          <Ionicons 
                            name={status === 'Im Dienst' ? 'shield-checkmark' : 
                                  status === 'Pause' ? 'time' : 
                                  status === 'Einsatz' ? 'flash' : 'person'} 
                            size={20} 
                            color={getStatusColor(status)} 
                          />
                          <Text style={dynamicStyles.shiftModernInput}>{users.length} Personen</Text>
                        </View>
                      </View>
                    )
                  ))}
                </View>

                {/* Detailed Attendance List */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>👮 Detaillierte Anwesenheit</Text>
                  
                  {Object.keys(usersByStatus).length === 0 ? (
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="people-outline" size={20} color={colors.textMuted} />
                      <Text style={[dynamicStyles.shiftModernInput, { color: colors.textMuted }]}>
                        Keine Anwesenheitsdaten verfügbar
                      </Text>
                    </View>
                  ) : (
                    <>
                      {Object.entries(usersByStatus).map(([status, users]) => 
                        users.length > 0 ? users.map((user, index) => (
                          <View key={`${status}-${user.id || index}`}>
                            <View style={dynamicStyles.shiftModernInputContainer}>
                              <Ionicons name="person" size={20} color={getStatusColor(status)} />
                              <Text style={dynamicStyles.shiftModernInput}>{user.username}</Text>
                            </View>
                            <Text style={dynamicStyles.shiftInputHint}>
                              🛡️ {status} • 👥 {user.patrol_team || 'Kein Team'} • 📱 {user.phone || 'Keine Nummer'}
                            </Text>
                            <Text style={[dynamicStyles.shiftInputHint, { marginTop: 4, marginBottom: 16 }]}>
                              🗺️ {user.assigned_district || 'Kein Bezirk'} • {user.is_online ? '🟢 Online' : '🔴 Offline'}
                            </Text>
                          </View>
                        )) : null
                      )}
                    </>
                  )}
                </View>
              </ScrollView>

              {/* Modern Action Buttons */}
              <View style={dynamicStyles.shiftModernModalActions}>
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.textMuted + '20' }]}
                  onPress={() => setShowAttendanceModal(false)}
                >
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: colors.textMuted }]}>
                    Schließen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.primary }]}
                  onPress={() => loadUsersByStatus()}
                >
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 8 }]}>
                    Aktualisieren
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Team Erstellung Modal - Exact Style like Urlaubsantrag */}
      <Modal
        visible={showAddTeamModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAddTeamModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={dynamicStyles.shiftModalOverlay}>
            <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
              {/* Modern Header */}
              <View style={dynamicStyles.shiftModernModalHeader}>
                <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.warning + '20' }]}>
                  <Ionicons name="people-circle" size={28} color={colors.warning} />
                </View>
                <View style={dynamicStyles.shiftModernModalTitleContainer}>
                  <Text style={dynamicStyles.shiftModernModalTitle}>👥 Neues Team erstellen</Text>
                  <Text style={dynamicStyles.shiftModernModalSubtitle}>Teams und Patrouillen verwalten</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.shiftModernModalCloseButton}
                  onPress={() => setShowAddTeamModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView 
                style={dynamicStyles.shiftModernModalContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Team Details */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>📝 Team-Informationen</Text>
                  
                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Team-Name *</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="people" size={20} color={colors.primary} />
                      <TextInput
                        style={dynamicStyles.shiftModernInput}
                        value={newTeamData.name}
                        onChangeText={(value) => setNewTeamData({...newTeamData, name: value})}
                        placeholder="z.B. Team Alpha, Streife Nord"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Beschreibung</Text>
                    <View style={[dynamicStyles.shiftModernInputContainer, { alignItems: 'flex-start' }]}>
                      <Ionicons name="document-text-outline" size={20} color={colors.primary} style={{ marginTop: 12 }} />
                      <TextInput
                        style={[dynamicStyles.shiftModernInput, { 
                          height: 100, 
                          textAlignVertical: 'top',
                          paddingTop: 16
                        }]}
                        value={newTeamData.description}
                        onChangeText={(value) => setNewTeamData({...newTeamData, description: value})}
                        placeholder="Aufgaben und Verantwortlichkeiten..."
                        placeholderTextColor={colors.textMuted}
                        multiline
                        numberOfLines={4}
                      />
                    </View>
                    <Text style={dynamicStyles.shiftInputHint}>
                      💡 Beschreibung der Aufgaben und Verantwortlichkeiten
                    </Text>
                  </View>

                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Zugewiesener Bezirk</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="map" size={20} color={colors.primary} />
                      <TextInput
                        style={dynamicStyles.shiftModernInput}
                        value={newTeamData.district}
                        onChangeText={(value) => setNewTeamData({...newTeamData, district: value})}
                        placeholder="z.B. Innenstadt, Nord, Süd"
                        placeholderTextColor={colors.textMuted}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Maximale Mitglieder</Text>
                    <View style={dynamicStyles.shiftModernInputContainer}>
                      <Ionicons name="person-add" size={20} color={colors.primary} />
                      <TextInput
                        style={dynamicStyles.shiftModernInput}
                        value={newTeamData.max_members.toString()}
                        onChangeText={(value) => {
                          const num = parseInt(value) || 1;
                          setNewTeamData({...newTeamData, max_members: Math.max(1, Math.min(20, num))});
                        }}
                        placeholder="6"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="number-pad"
                      />
                    </View>
                    <Text style={dynamicStyles.shiftInputHint}>
                      💡 Empfohlen: 4-8 Mitglieder pro Team für optimale Effizienz
                    </Text>
                  </View>
                </View>

                {/* Team-Mitglieder Auswahl */}
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>👥 Team-Mitglieder</Text>
                  
                  {/* Verfügbare Benutzer */}
                  <View>
                    <Text style={dynamicStyles.shiftModernInputLabel}>Verfügbare Benutzer ({availableUsers.length})</Text>
                    {availableUsers.length === 0 ? (
                      <View style={dynamicStyles.shiftModernInputContainer}>
                        <Ionicons name="people-outline" size={20} color={colors.textMuted} />
                        <Text style={[dynamicStyles.shiftModernInput, { color: colors.textMuted }]}>
                          Keine Benutzer verfügbar
                        </Text>
                      </View>
                    ) : (
                      availableUsers.map((user, index) => {
                        const isSelected = newTeamData.selectedMembers.some(member => member.id === user.id);
                        return (
                          <TouchableOpacity
                            key={user.id || index}
                            style={[
                              dynamicStyles.shiftModernInputContainer,
                              {
                                backgroundColor: isSelected ? colors.success + '20' : colors.cardBackground,
                                borderColor: isSelected ? colors.success : colors.border,
                                borderWidth: 1,
                                marginBottom: 8
                              }
                            ]}
                            onPress={() => {
                              if (isSelected) {
                                // Entfernen
                                setNewTeamData({
                                  ...newTeamData,
                                  selectedMembers: newTeamData.selectedMembers.filter(member => member.id !== user.id)
                                });
                              } else {
                                // Hinzufügen (aber maximal max_members)
                                if (newTeamData.selectedMembers.length < newTeamData.max_members) {
                                  setNewTeamData({
                                    ...newTeamData,
                                    selectedMembers: [...newTeamData.selectedMembers, user]
                                  });
                                } else {
                                  Alert.alert('⚠️ Limit erreicht', `Maximal ${newTeamData.max_members} Mitglieder pro Team`);
                                }
                              }
                            }}
                          >
                            <Ionicons 
                              name={isSelected ? "checkmark-circle" : "person"} 
                              size={20} 
                              color={isSelected ? colors.success : colors.primary} 
                            />
                            <View style={{ flex: 1, marginLeft: 12 }}>
                              <Text style={[dynamicStyles.shiftModernInput, { 
                                fontWeight: isSelected ? '600' : '400', 
                                color: isSelected ? colors.success : colors.text 
                              }]}>
                                {user.username}
                              </Text>
                              <Text style={[dynamicStyles.shiftInputHint, { fontSize: 12, marginTop: 2 }]}>
                                {user.role || 'Benutzer'} • {user.department || 'Allgemein'}
                              </Text>
                            </View>
                            {isSelected && (
                              <Ionicons name="checkmark" size={16} color={colors.success} />
                            )}
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </View>

                  {/* Ausgewählte Mitglieder Übersicht */}
                  {newTeamData.selectedMembers.length > 0 && (
                    <View>
                      <Text style={dynamicStyles.shiftModernInputLabel}>
                        Ausgewählte Mitglieder ({newTeamData.selectedMembers.length}/{newTeamData.max_members})
                      </Text>
                      <View style={[dynamicStyles.shiftModernInputContainer, { 
                        backgroundColor: colors.success + '10',
                        borderColor: colors.success + '40',
                        borderWidth: 1,
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        paddingVertical: 12
                      }]}>
                        <Ionicons name="people" size={20} color={colors.success} style={{ marginRight: 8 }} />
                        {newTeamData.selectedMembers.map((member, index) => (
                          <View key={member.id || index} style={{
                            backgroundColor: colors.success + '20',
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 12,
                            marginRight: 6,
                            marginBottom: 4,
                            flexDirection: 'row',
                            alignItems: 'center'
                          }}>
                            <Text style={{ 
                              color: colors.success, 
                              fontSize: 12, 
                              fontWeight: '500' 
                            }}>
                              {member.username}
                            </Text>
                            <TouchableOpacity
                              style={{ marginLeft: 4 }}
                              onPress={() => {
                                setNewTeamData({
                                  ...newTeamData,
                                  selectedMembers: newTeamData.selectedMembers.filter(m => m.id !== member.id)
                                });
                              }}
                            >
                              <Ionicons name="close-circle" size={16} color={colors.success} />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                      <Text style={dynamicStyles.shiftInputHint}>
                        💡 Tippen Sie auf einen Namen, um ihn zu entfernen
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>

              {/* Modern Action Buttons */}
              <View style={dynamicStyles.shiftModernModalActions}>
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.textMuted + '20' }]}
                  onPress={() => setShowAddTeamModal(false)}
                >
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: colors.textMuted }]}>
                    Abbrechen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.success }]}
                  onPress={createNewTeam}
                >
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 8 }]}>
                    Team erstellen
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Rejection Modal für Urlaubsanträge */}
      <Modal 
        visible={showRejectionModal} 
        transparent={true}
        animationType="fade" 
        onRequestClose={() => setShowRejectionModal(false)}
      >
        <View style={dynamicStyles.shiftModalOverlay}>
          <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '60%' }]}>
            {/* Modern Header */}
            <View style={dynamicStyles.shiftModernModalHeader}>
              <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.error + '20' }]}>
                <Ionicons name="close-circle" size={28} color={colors.error} />
              </View>
              <View style={dynamicStyles.shiftModernModalTitleContainer}>
                <Text style={dynamicStyles.shiftModernModalTitle}>❌ Urlaubsantrag ablehnen</Text>
                <Text style={dynamicStyles.shiftModernModalSubtitle}>Ablehnungsgrund angeben</Text>
              </View>
              <TouchableOpacity
                style={dynamicStyles.shiftModernModalCloseButton}
                onPress={() => setShowRejectionModal(false)}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={dynamicStyles.shiftModernModalContent}>
              <View style={dynamicStyles.shiftModernFormSection}>
                <Text style={dynamicStyles.shiftModernSectionLabel}>📝 Begründung der Ablehnung</Text>
                <View style={dynamicStyles.shiftModernInputContainer}>
                  <Ionicons name="document-text-outline" size={20} color={colors.error} />
                  <TextInput
                    style={[dynamicStyles.shiftModernInput, { 
                      height: 100, 
                      textAlignVertical: 'top',
                      paddingTop: 16
                    }]}
                    value={rejectionReason}
                    onChangeText={setRejectionReason}
                    placeholder="z.B. Personalmangel, betriebliche Notwendigkeiten, Urlaubssperre..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    numberOfLines={4}
                  />
                </View>
                <Text style={dynamicStyles.shiftInputHint}>
                  ⚠️ Eine Begründung ist erforderlich für die Ablehnung
                </Text>
              </View>
            </View>

            {/* Modern Action Buttons */}
            <View style={dynamicStyles.shiftModernModalActions}>
              <TouchableOpacity
                style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.textMuted + '20' }]}
                onPress={() => {
                  setShowRejectionModal(false);
                  setRejectionReason('');
                  setRejectionVacationId(null);
                }}
              >
                <Text style={[dynamicStyles.shiftModernActionButtonText, { color: colors.textMuted }]}>
                  Abbrechen
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.error }]}
                onPress={() => {
                  if (rejectionReason.trim()) {
                    handleVacationApproval(rejectionVacationId, 'reject', rejectionReason);
                    setShowRejectionModal(false);
                    setRejectionReason('');
                    setRejectionVacationId(null);
                  } else {
                    Alert.alert('⚠️ Fehler', 'Bitte geben Sie einen Ablehnungsgrund an');
                  }
                }}
              >
                <Ionicons name="close-circle" size={18} color="#FFFFFF" />
                <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 8 }]}>
                  Antrag ablehnen
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Team Chat Modal */}
      <Modal
        visible={showTeamChatModal}
        animationType="slide"
        onRequestClose={() => setShowTeamChatModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.header}>
            <TouchableOpacity style={dynamicStyles.closeButton} onPress={() => setShowTeamChatModal(false)}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={dynamicStyles.headerTitle}>💬 Team Chat</Text>
            <View style={{ width: 60 }} />
          </View>

          <KeyboardAvoidingView 
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Chat Header Info */}
            <View style={[dynamicStyles.formGroup, { backgroundColor: colors.primary + '10', borderRadius: 12, margin: 16, padding: 12 }]}>
              <Text style={[dynamicStyles.formLabel, { color: colors.primary }]}>
                👥 {userTeam?.name || 'Team Chat'}
              </Text>
              <Text style={[dynamicStyles.formText, { fontSize: 12, color: colors.textMuted }]}>
                {userTeam?.members?.length || 0} Mitglieder • Echtzeit-Kommunikation
              </Text>
            </View>

            {/* Chat Messages */}
            <ScrollView 
              style={{ flex: 1, paddingHorizontal: 16 }}
              showsVerticalScrollIndicator={false}
              ref={(ref) => {
                if (ref && chatMessages.length > 0) {
                  ref.scrollToEnd({ animated: true });
                }
              }}
            >
              {chatMessages.length === 0 ? (
                <View style={[dynamicStyles.formGroup, { alignItems: 'center', marginTop: 50 }]}>
                  <Ionicons name="chatbubbles-outline" size={64} color={colors.textMuted} />
                  <Text style={[dynamicStyles.formLabel, { color: colors.textMuted, textAlign: 'center', marginTop: 16 }]}>
                    Noch keine Nachrichten
                  </Text>
                  <Text style={[dynamicStyles.formText, { color: colors.textMuted, textAlign: 'center', marginTop: 8 }]}>
                    Schreiben Sie die erste Nachricht in diesem Team-Chat
                  </Text>
                </View>
              ) : (
                chatMessages.map((message, index) => {
                  const isOwnMessage = message.sender_id === user?.id;
                  return (
                    <View
                      key={index}
                      style={{
                        flexDirection: 'row',
                        justifyContent: isOwnMessage ? 'flex-end' : 'flex-start',
                        marginBottom: 12,
                        alignItems: 'flex-end'
                      }}
                    >
                      {!isOwnMessage && (
                        <View style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: colors.primary + '20',
                          justifyContent: 'center',
                          alignItems: 'center',
                          marginRight: 8
                        }}>
                          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                            {message.sender_username?.charAt(0).toUpperCase() || '?'}
                          </Text>
                        </View>
                      )}
                      
                      <View style={{
                        maxWidth: '75%',
                        backgroundColor: isOwnMessage ? colors.primary : colors.cardBackground,
                        padding: 12,
                        borderRadius: 18,
                        borderBottomRightRadius: isOwnMessage ? 4 : 18,
                        borderBottomLeftRadius: isOwnMessage ? 18 : 4,
                        shadowColor: colors.shadow,
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.1,
                        shadowRadius: 2,
                        elevation: 2
                      }}>
                        {!isOwnMessage && (
                          <Text style={{
                            fontSize: 11,
                            color: colors.textMuted,
                            fontWeight: '600',
                            marginBottom: 4
                          }}>
                            {message.sender_username}
                          </Text>
                        )}
                        <Text style={{
                          color: isOwnMessage ? '#FFFFFF' : colors.text,
                          fontSize: 15,
                          lineHeight: 20
                        }}>
                          {message.content}
                        </Text>
                        <Text style={{
                          fontSize: 10,
                          color: isOwnMessage ? '#FFFFFF80' : colors.textMuted,
                          marginTop: 4,
                          textAlign: isOwnMessage ? 'right' : 'left'
                        }}>
                          {message.timestamp ? new Date(message.timestamp).toLocaleTimeString('de-DE', { 
                            hour: '2-digit', 
                            minute: '2-digit' 
                          }) : 'Jetzt'}
                        </Text>
                      </View>

                      {isOwnMessage && (
                        <View style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: colors.success + '20',
                          justifyContent: 'center',
                          alignItems: 'center',
                          marginLeft: 8
                        }}>
                          <Text style={{ color: colors.success, fontSize: 12, fontWeight: '600' }}>
                            {user?.username?.charAt(0).toUpperCase() || 'S'}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Message Input */}
            <View style={{
              flexDirection: 'row',
              padding: 16,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
              alignItems: 'flex-end'
            }}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <TextInput
                  style={[dynamicStyles.formInput, {
                    minHeight: 40,
                    maxHeight: 100,
                    paddingTop: 12,
                    paddingBottom: 12,
                    textAlignVertical: 'top'
                  }]}
                  value={newMessage}
                  onChangeText={setNewMessage}
                  placeholder="Nachricht schreiben..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={1}
                />
              </View>
              <TouchableOpacity
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: newMessage.trim() ? colors.primary : colors.textMuted,
                  justifyContent: 'center',
                  alignItems: 'center',
                  shadowColor: colors.shadow,
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.2,
                  shadowRadius: 4,
                  elevation: 4
                }}
                onPress={() => {
                  if (newMessage.trim()) {
                    const message = {
                      id: Date.now().toString(),
                      content: newMessage.trim(),
                      sender_id: user?.id,
                      sender_username: user?.username,
                      timestamp: new Date().toISOString(),
                      team_id: userTeam?.id
                    };
                    setChatMessages(prev => [...prev, message]);
                    setNewMessage('');
                    
                    // Hier würde die Socket.IO Implementierung für Echtzeit-Chat kommen
                    console.log('💬 Message sent:', message);
                  }
                }}
                disabled={!newMessage.trim()}
              >
                <Ionicons name="send" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* SOS Modal - AddUserModal Style */}
      <Modal
        visible={showSOSModal}
        animationType="slide"
        onRequestClose={() => setShowSOSModal(false)}
      >
        <SafeAreaView style={dynamicStyles.container}>
          <View style={dynamicStyles.profileModalHeader}>
            <TouchableOpacity 
              style={dynamicStyles.profileCloseButton}
              onPress={() => setShowSOSModal(false)}
            >
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </TouchableOpacity>
            <Text style={dynamicStyles.profileModalTitle}>🚨 NOTFALL-ALARM</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView style={dynamicStyles.profileModalContent} showsVerticalScrollIndicator={false}>
            {/* Warning Info Card */}
            <View style={dynamicStyles.profileInfoCard}>
              <Text style={[dynamicStyles.profileInfoText, { color: colors.error }]}>
                ⚠️ Nur bei echten Notfällen verwenden! Alle Team-Mitglieder werden sofort alarmiert und Ihr GPS-Standort wird übertragen.
              </Text>
            </View>

            <Text style={dynamicStyles.profileSectionTitle}>📍 Standort-Information</Text>

            <View style={dynamicStyles.profileFormGroup}>
              <View style={[dynamicStyles.profileInfoCard, { backgroundColor: colors.success + '10', borderColor: colors.success + '30' }]}>
                <Text style={[dynamicStyles.profileInfoText, { color: colors.success }]}>
                  📡 Ihr aktueller Standort wird automatisch ermittelt und an alle Team-Mitglieder gesendet, damit diese schnell Hilfe leisten können.
                </Text>
              </View>
            </View>

            <Text style={dynamicStyles.profileSectionTitle}>🚨 Alarm-Details</Text>

            <View style={dynamicStyles.profileFormGroup}>
              <View style={dynamicStyles.sosAlarmCard}>
                <View style={dynamicStyles.sosAlarmIcon}>
                  <Ionicons name="alert-circle" size={32} color={colors.error} />
                </View>
                <View style={dynamicStyles.sosAlarmContent}>
                  <Text style={dynamicStyles.sosAlarmTitle}>Notfall-Broadcast</Text>
                  <Text style={dynamicStyles.sosAlarmDescription}>
                    • Sofortige Benachrichtigung aller Team-Mitglieder{'\n'}
                    • GPS-Koordinaten werden übertragen{'\n'}
                    • Zeitstempel des Alarms wird gespeichert{'\n'}
                    • Automatische Protokollierung für Berichte
                  </Text>
                </View>
              </View>
            </View>

            <Text style={dynamicStyles.profileSectionTitle}>⚡ Aktion</Text>

            <TouchableOpacity 
              style={[dynamicStyles.profileSaveButton, { 
                backgroundColor: colors.error,
                paddingVertical: 20,
                marginTop: 16,
              }]}
              onPress={sendSOSAlarm}
            >
              <Ionicons name="warning" size={24} color="#FFFFFF" />
              <Text style={[dynamicStyles.profileSaveButtonText, { marginLeft: 12 }]}>
                🚨 NOTFALL-ALARM SENDEN
              </Text>
            </TouchableOpacity>

            <View style={[dynamicStyles.profileInfoCard, { marginTop: 16, backgroundColor: colors.textMuted + '10' }]}>
              <Text style={[dynamicStyles.profileInfoText, { fontSize: 12, color: colors.textMuted }]}>
                💡 Der Alarm wird sofort an alle verfügbaren Team-Mitglieder gesendet. Missbrauch kann disziplinäre Maßnahmen zur Folge haben.
              </Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ✅ TEAM ASSIGNMENT MODAL - VOLLSTÄNDIGE IMPLEMENTIERUNG */}
      <Modal
        visible={showTeamAssignmentModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowTeamAssignmentModal(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={{ 
            flex: 1, 
            backgroundColor: 'rgba(0,0,0,0.5)', 
            justifyContent: 'center', 
            alignItems: 'center' 
          }}>
            <View style={{
              backgroundColor: colors.surface,
              borderRadius: 20,
              padding: 24,
              margin: 16,
              width: '95%',
              maxHeight: '90%',
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.3,
              shadowRadius: 12,
              elevation: 12
            }}>
              
              {/* Header */}
              <View style={{ 
                flexDirection: 'row', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                marginBottom: 24,
                paddingBottom: 16,
                borderBottomWidth: 1,
                borderBottomColor: colors.border
              }}>
                <Text style={{
                  fontSize: 22,
                  fontWeight: 'bold',
                  color: colors.text,
                  flex: 1
                }}>
                  👥 Team-Zuordnung
                </Text>
                <TouchableOpacity
                  onPress={() => setShowTeamAssignmentModal(false)}
                  style={{
                    padding: 12,
                    backgroundColor: colors.card,
                    borderRadius: 12,
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                
                {/* Benutzer-Auswahl - MODERNE VERSION VON BEZIRKS-ZUORDNUNG */}
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: colors.text,
                  marginBottom: 12
                }}>
                  👤 Benutzer auswählen:
                </Text>
                
                <View style={{ 
                  height: 120, 
                  marginBottom: 20,
                  backgroundColor: colors.background,
                  borderRadius: 16,
                  padding: 4,
                  borderWidth: 1,
                  borderColor: colors.border + '60',
                  shadowColor: colors.shadow,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.1,
                  shadowRadius: 12,
                  elevation: 6
                }}>
                  <ScrollView 
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ 
                      paddingHorizontal: 8, 
                      paddingVertical: 8,
                      alignItems: 'center'
                    }}
                    decelerationRate="fast"
                    snapToInterval={136}
                    snapToAlignment="center"
                    bounces={true}
                    style={{ flex: 1 }}
                  >
                    {availableUsers.map((user, index) => (
                      <TouchableOpacity
                        key={user.id}
                        onPress={() => {
                          setSelectedUser(user);
                          console.log('👤 Benutzer für Team-Zuordnung ausgewählt:', user.username);
                        }}
                        style={{
                          backgroundColor: selectedUser?.id === user.id ? colors.primary : colors.surface,
                          padding: 16,
                          marginHorizontal: 8,
                          borderRadius: 16,
                          width: 120,
                          alignItems: 'center',
                          borderWidth: selectedUser?.id === user.id ? 3 : 1,
                          borderColor: selectedUser?.id === user.id ? colors.primary : colors.border + '40',
                          minHeight: 100,
                          justifyContent: 'center',
                          shadowColor: selectedUser?.id === user.id ? colors.primary : colors.shadow,
                          shadowOffset: { width: 0, height: selectedUser?.id === user.id ? 6 : 2 },
                          shadowOpacity: selectedUser?.id === user.id ? 0.3 : 0.1,
                          shadowRadius: selectedUser?.id === user.id ? 8 : 4,
                          elevation: selectedUser?.id === user.id ? 8 : 3,
                          transform: selectedUser?.id === user.id ? [{ scale: 1.05 }] : [{ scale: 1 }],
                          position: 'relative'
                        }}
                        activeOpacity={0.7}
                      >
                        {selectedUser?.id === user.id && (
                          <View style={{
                            position: 'absolute',
                            top: -2,
                            right: -2,
                            backgroundColor: colors.success,
                            borderRadius: 12,
                            width: 24,
                            height: 24,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 2,
                            borderColor: colors.surface,
                            zIndex: 10
                          }}>
                            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                          </View>
                        )}
                        
                        <Text style={{
                          color: selectedUser?.id === user.id ? '#FFFFFF' : colors.text,
                          fontWeight: '700',
                          fontSize: 14,
                          textAlign: 'center',
                          marginBottom: 6
                        }}>
                          {user.username}
                        </Text>
                        <Text style={{
                          color: selectedUser?.id === user.id ? 'rgba(255,255,255,0.9)' : colors.textMuted,
                          fontSize: 11,
                          textAlign: 'center',
                          fontWeight: '500',
                          backgroundColor: selectedUser?.id === user.id ? 'rgba(255,255,255,0.2)' : colors.card + '80',
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 8,
                          overflow: 'hidden'
                        }}>
                          {user.patrol_team || 'Kein Team'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                {/* ✅ SYNTAX FIX: Einfache Team-Liste ohne komplexe Syntax */}
                <Text style={{
                  fontSize: 16,
                  fontWeight: '600',
                  color: colors.text,
                  marginBottom: 12
                }}>
                  👥 Team auswählen:
                </Text>
                
                <TouchableOpacity
                  onPress={() => setSelectedTeam({ id: 'alpha', name: 'Team Alpha', description: 'Hauptteam', status: 'Aktiv' })}
                  style={{
                    backgroundColor: selectedTeam?.id === 'alpha' ? colors.primary + '20' : colors.card,
                    padding: 16,
                    marginVertical: 4,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: selectedTeam?.id === 'alpha' ? colors.primary : colors.border,
                    flexDirection: 'row',
                    alignItems: 'center'
                  }}
                >
                  <Ionicons 
                    name={selectedTeam?.id === 'alpha' ? "radio-button-on" : "radio-button-off"} 
                    size={20} 
                    color={selectedTeam?.id === 'alpha' ? colors.primary : colors.textMuted} 
                  />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>Team Alpha</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 2 }}>Hauptteam - Patrouillen</Text>
                  </View>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.success + '20' }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.success }}>Aktiv</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setSelectedTeam({ id: 'bravo', name: 'Team Bravo', description: 'Verkehr', status: 'Aktiv' })}
                  style={{
                    backgroundColor: selectedTeam?.id === 'bravo' ? colors.primary + '20' : colors.card,
                    padding: 16,
                    marginVertical: 4,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: selectedTeam?.id === 'bravo' ? colors.primary : colors.border,
                    flexDirection: 'row',
                    alignItems: 'center'
                  }}
                >
                  <Ionicons 
                    name={selectedTeam?.id === 'bravo' ? "radio-button-on" : "radio-button-off"} 
                    size={20} 
                    color={selectedTeam?.id === 'bravo' ? colors.primary : colors.textMuted} 
                  />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>Team Bravo</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 2 }}>Verkehrsüberwachung</Text>
                  </View>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.success + '20' }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.success }}>Aktiv</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setSelectedTeam({ id: 'charlie', name: 'Team Charlie', description: 'Ermittlung', status: 'Aktiv' })}
                  style={{
                    backgroundColor: selectedTeam?.id === 'charlie' ? colors.primary + '20' : colors.card,
                    padding: 16,
                    marginVertical: 4,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: selectedTeam?.id === 'charlie' ? colors.primary : colors.border,
                    flexDirection: 'row',
                    alignItems: 'center'
                  }}
                >
                  <Ionicons 
                    name={selectedTeam?.id === 'charlie' ? "radio-button-on" : "radio-button-off"} 
                    size={20} 
                    color={selectedTeam?.id === 'charlie' ? colors.primary : colors.textMuted} 
                  />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>Team Charlie</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 2 }}>Ermittlungen & Sonderaufgaben</Text>
                  </View>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.success + '20' }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.success }}>Aktiv</Text>
                  </View>
                </TouchableOpacity>

                {/* Rollen-Auswahl */}
                {selectedTeam && (
                  <View style={{ marginTop: 20 }}>
                    <Text style={{
                      fontSize: 16,
                      fontWeight: '600',
                      color: colors.text,
                      marginBottom: 12
                    }}>
                      🎖️ Rolle im Team zuweisen:
                    </Text>
                    
                    {[
                      { id: 'leader', name: 'Teamleiter', description: 'Führung und Koordination', icon: 'star' },
                      { id: 'deputy', name: 'Stellvertreter', description: 'Unterstützung der Führung', icon: 'star-half' },
                      { id: 'specialist', name: 'Spezialist', description: 'Fachbereich-Experte', icon: 'construct' },
                      { id: 'officer', name: 'Beamter', description: 'Standard-Teammitglied', icon: 'person' },
                      { id: 'trainee', name: 'Auszubildender', description: 'In Ausbildung', icon: 'school' }
                    ].map((role) => (
                      <TouchableOpacity
                        key={role.id}
                        onPress={() => setSelectedRole(role)}
                        style={{
                          backgroundColor: selectedRole?.id === role.id ? colors.success + '20' : colors.card,
                          padding: 12,
                          marginVertical: 2,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: selectedRole?.id === role.id ? colors.success : colors.border + '40',
                          flexDirection: 'row',
                          alignItems: 'center'
                        }}
                      >
                        <Ionicons 
                          name={role.icon} 
                          size={18} 
                          color={selectedRole?.id === role.id ? colors.success : colors.primary} 
                        />
                        <View style={{ marginLeft: 10, flex: 1 }}>
                          <Text style={{
                            color: colors.text,
                            fontWeight: '600',
                            fontSize: 14
                          }}>
                            {role.name}
                          </Text>
                          <Text style={{
                            color: colors.textMuted,
                            fontSize: 12
                          }}>
                            {role.description}
                          </Text>
                        </View>
                        <Ionicons 
                          name={selectedRole?.id === role.id ? "checkmark-circle" : "radio-button-off"} 
                          size={18} 
                          color={selectedRole?.id === role.id ? colors.success : colors.textMuted} 
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Aktuelle Zuordnung anzeigen */}
                {selectedUser && (
                  <View style={{
                    backgroundColor: colors.warning + '20',
                    padding: 16,
                    marginTop: 16,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.warning
                  }}>
                    <Text style={{
                      color: colors.text,
                      fontWeight: '600',
                      marginBottom: 8
                    }}>
                      📋 Aktuelle Team-Zuordnung:
                    </Text>
                    <Text style={{
                      color: colors.textSecondary,
                      fontSize: 14
                    }}>
                      <Text style={{ fontWeight: '600' }}>{selectedUser.username}</Text> ist aktuell dem Team{' '}
                      <Text style={{ fontWeight: '600', color: colors.warning }}>
                        "{selectedUser.patrol_team || 'Nicht zugewiesen'}"
                      </Text> zugeordnet.
                    </Text>
                  </View>
                )}

              </ScrollView>

              {/* Action Buttons */}
              <View style={{ 
                flexDirection: 'row', 
                marginTop: 20,
                paddingTop: 16,
                borderTopWidth: 1,
                borderTopColor: colors.border
              }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: colors.textMuted + '20',
                    paddingVertical: 14,
                    paddingHorizontal: 20,
                    borderRadius: 12,
                    marginRight: 8,
                    alignItems: 'center'
                  }}
                  onPress={() => setShowTeamAssignmentModal(false)}
                >
                  <Text style={{
                    color: colors.textMuted,
                    fontWeight: '600',
                    fontSize: 16
                  }}>
                    Abbrechen
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: selectedUser && selectedTeam && selectedRole ? colors.primary : colors.textMuted + '40',
                    paddingVertical: 14,
                    paddingHorizontal: 20,
                    borderRadius: 12,
                    marginLeft: 8,
                    alignItems: 'center'
                  }}
                  onPress={async () => {
                    if (!selectedUser || !selectedTeam || !selectedRole) {
                      Alert.alert('⚠️ Fehler', 'Bitte wählen Sie einen Benutzer, ein Team und eine Rolle aus.');
                      return;
                    }
                    
                    try {
                      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
                      
                      // Team-Zuordnung über User-Update API
                      await axios.put(`${API_URL}/api/admin/users/${selectedUser.id}/assign`, {
                        patrol_team: selectedTeam.id,
                        team_role: selectedRole.id
                      }, config);
                      
                      Alert.alert('✅ Erfolg', `${selectedUser.username} wurde erfolgreich dem Team "${selectedTeam.name}" mit der Rolle "${selectedRole.name}" zugeordnet!`);
                      
                      // Modal schließen und Daten neu laden
                      setShowTeamAssignmentModal(false);
                      setSelectedUser(null);
                      setSelectedTeam(null);
                      setSelectedRole(null);
                      
                      // User-Listen neu laden
                      await loadUsersByStatus();
                      await loadAvailableUsers();
                      
                      // ✅ FIX: Wenn der zugeordnete Benutzer der aktuelle Benutzer ist,
                      // dann profileData und user-Kontext sofort aktualisieren für "Mein Team"
                      if (selectedUser.id === user?.id) {
                        try {
                          const userResponse = await axios.get(`${API_URL}/api/auth/profile`, config);
                          console.log('🔄 User-Profil nach Team-Zuordnung neu geladen:', userResponse.data);
                          
                          await updateUser(userResponse.data);
                          
                          // ✅ CRITICAL FIX: profileData sofort mit Team-Daten synchronisieren
                          const updatedProfileData = {
                            username: userResponse.data.username || '',
                            phone: userResponse.data.phone || '',
                            service_number: userResponse.data.service_number || '',
                            rank: userResponse.data.rank || '',
                            department: userResponse.data.department || '',
                            photo: userResponse.data.photo || '',
                            notification_sound: userResponse.data.notification_sound || 'default',
                            vibration_pattern: userResponse.data.vibration_pattern || 'standard',
                            battery_saver_mode: userResponse.data.battery_saver_mode || false,
                            check_in_interval: userResponse.data.check_in_interval || 30,
                            assigned_district: userResponse.data.assigned_district || '',
                            // ✅ WICHTIGSTER FIX: patrol_team SOFORT aktualisieren
                            patrol_team: userResponse.data.patrol_team || selectedTeam.id
                          };
                          
                          setProfileData(updatedProfileData);
                          console.log('✅ profileData mit Team-Daten aktualisiert:', updatedProfileData);
                          console.log('✅ Neues patrol_team:', updatedProfileData.patrol_team);
                          
                          // ✅ EXTRA FIX: Auch localStorage/AsyncStorage aktualisieren
                          try {
                            if (typeof Storage !== 'undefined') {
                              localStorage.setItem('user_profile', JSON.stringify(updatedProfileData));
                              console.log('✅ LocalStorage mit Team-Daten aktualisiert');
                            }
                          } catch (storageError) {
                            console.log('⚠️ LocalStorage nicht verfügbar:', storageError);
                          }
                          
                        } catch (error) {
                          console.error('❌ Fehler beim Aktualisieren des eigenen Team-Profils:', error);
                          
                          // ✅ FALLBACK: Wenn Backend-Call fehlschlägt, wenigstens lokale Daten aktualisieren
                          setProfileData(prev => ({
                            ...prev,
                            patrol_team: selectedTeam.id
                          }));
                          console.log('✅ Fallback: profileData lokal mit Team aktualisiert:', selectedTeam.id);
                        }
                      }
                      
                    } catch (error) {
                      console.error('❌ Team assignment error:', error);
                      Alert.alert('❌ Fehler', 'Team-Zuordnung fehlgeschlagen: ' + (error.response?.data?.detail || error.message));
                    }
                  }}
                  disabled={!selectedUser || !selectedTeam || !selectedRole}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="people" size={18} color="#FFFFFF" />
                    <Text style={{
                      color: '#FFFFFF',
                      fontWeight: '600',
                      fontSize: 16,
                      marginLeft: 8
                    }}>
                      Team zuordnen
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ✅ Personal Vacation Modal */}
      <VacationFormModal />

      {/* ✅ NEU: Sick Leave Management Modal für Admin */}
      <Modal
        visible={showSickLeaveManagementModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowSickLeaveManagementModal(false)}
      >
        <KeyboardAvoidingView 
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={dynamicStyles.shiftModalOverlay}>
            <View style={[dynamicStyles.shiftModalContainer, { maxHeight: '80%' }]}>
              {/* Header */}
              <View style={dynamicStyles.shiftModernModalHeader}>
                <View style={[dynamicStyles.shiftModernModalIconContainer, { backgroundColor: colors.error + '20' }]}>
                  <Ionicons name="medical" size={28} color={colors.error} />
                </View>
                <View style={dynamicStyles.shiftModernModalTitleContainer}>
                  <Text style={dynamicStyles.shiftModernModalTitle}>🏥 Krankmeldungen</Text>
                  <Text style={dynamicStyles.shiftModernModalSubtitle}>Genehmigen • Ablehnen • Verwalten</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.shiftModernModalCloseButton}
                  onPress={() => setShowSickLeaveManagementModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView 
                style={dynamicStyles.shiftModernModalContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={dynamicStyles.shiftModernFormSection}>
                  <Text style={dynamicStyles.shiftModernSectionLabel}>⏳ Ausstehende Krankmeldungen</Text>
                  
                  {pendingSickLeave.length === 0 ? (
                    <View style={dynamicStyles.emptyStateContainer}>
                      <Ionicons name="medical-outline" size={48} color={colors.textMuted} />
                      <Text style={dynamicStyles.emptyStateText}>
                        Keine ausstehenden Krankmeldungen
                      </Text>
                    </View>
                  ) : (
                    pendingSickLeave.slice(0, 3).map(sickness => (
                      <View key={sickness.id} style={[dynamicStyles.shiftModernVacationCard, {
                        borderLeftColor: colors.error,
                        borderLeftWidth: 4
                      }]}>
                        {/* Rotes X Icon - genau wie im Bild */}
                        <View style={{
                          position: 'absolute',
                          top: 16,
                          right: 16,
                          backgroundColor: colors.error,
                          borderRadius: 12,
                          width: 24,
                          height: 24,
                          justifyContent: 'center',
                          alignItems: 'center'
                        }}>
                          <Ionicons name="close" size={16} color="#FFFFFF" />
                        </View>

                        <View>
                          <Text style={dynamicStyles.shiftModernInputLabel}>{sickness.user_name}</Text>
                          <View style={dynamicStyles.shiftModernInputContainer}>
                            <Ionicons name="calendar-outline" size={20} color={colors.error} />
                            <Text style={dynamicStyles.shiftModernInput}>
                              {sickness.start_date} bis {sickness.end_date}
                            </Text>
                          </View>
                          <Text style={dynamicStyles.shiftInputHint}>
                            🏥 Grund: {sickness.reason || 'Nicht angegeben'}
                          </Text>
                          {sickness.medical_certificate && (
                            <Text style={[dynamicStyles.shiftInputHint, { color: colors.success }]}>
                              📄 Ärztliches Attest vorhanden
                            </Text>
                          )}
                        </View>
                        
                        {/* Genehmigen/Ablehnen Buttons - nur bei pending */}
                        {sickness.status === 'pending' && (
                          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 20 }}>
                            <TouchableOpacity 
                              style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.success, flex: 1, marginHorizontal: 0 }]}
                              onPress={() => handleSickLeaveApproval(sickness.id, 'approve')}
                            >
                              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                              <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 6 }]}>Genehmigen</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                              style={[dynamicStyles.shiftModernActionButton, { backgroundColor: colors.error, flex: 1, marginHorizontal: 0 }]}
                              onPress={() => handleSickLeaveApproval(sickness.id, 'reject')}
                            >
                              <Ionicons name="close" size={16} color="#FFFFFF" />
                              <Text style={[dynamicStyles.shiftModernActionButtonText, { color: '#FFFFFF', marginLeft: 6 }]}>Ablehnen</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

    </SafeAreaView>
  );
};

// Main App Component
export default function App() {
  const [globalAppConfig, setGlobalAppConfig] = useState({
    app_name: "Stadtwache",
    app_subtitle: "Polizei Management System",
    organization_name: "Sicherheitsbehörde Schwelm",
    primary_color: "#1E40AF",
    success_color: "#10B981",
    warning_color: "#F59E0B",
    error_color: "#EF4444"
  });

  return (
    <ThemeProvider appConfig={globalAppConfig}>
      <AuthProvider>
        <AppContent appConfig={globalAppConfig} setAppConfig={setGlobalAppConfig} />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Error Boundary Component
class MainAppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    console.log('🚨 MainApp Error Boundary caught error:', error);
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.log('🚨 MainApp Error details:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000000' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 18, marginBottom: 20 }}>
            MainApp Rendering Error
          </Text>
          <Text style={{ color: '#FF6B6B', fontSize: 14, textAlign: 'center', marginHorizontal: 20 }}>
            {this.state.error?.toString() || 'Unknown error in MainApp'}
          </Text>
          <TouchableOpacity 
            style={{ backgroundColor: '#007AFF', padding: 15, borderRadius: 8, marginTop: 20 }}
            onPress={() => this.setState({ hasError: false, error: null })}
          >
            <Text style={{ color: '#FFFFFF' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

// AppContent component - the main rendering logic
const AppContent = ({ appConfig, setAppConfig }) => {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  // Load app configuration
  const loadAppConfig = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/app/config`);
      setAppConfig(response.data);
      console.log('📱 App configuration loaded:', response.data);
    } catch (error) {
      console.error('❌ Failed to load app configuration:', error);
    }
  };

  useEffect(() => {
    loadAppConfig();
  }, []);

  const dynamicStyles = StyleSheet.create({
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    loadingText: {
      marginTop: 20,
      fontSize: 18,
      color: colors.text,
      fontWeight: '600',
    },
  });

  if (loading) {
    return (
      <SafeAreaView style={dynamicStyles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={dynamicStyles.loadingText}>Stadtwache wird geladen...</Text>
      </SafeAreaView>
    );
  }

  return user ? (
    <MainAppErrorBoundary>
      <MainApp appConfig={appConfig} setAppConfig={setAppConfig} />
    </MainAppErrorBoundary>
  ) : (
    <LoginScreen appConfig={appConfig} />
  );
};
