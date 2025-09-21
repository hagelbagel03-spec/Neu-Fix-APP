import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
  Switch,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const { width } = Dimensions.get('window');
const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:8001";

// Theme Hook
const useTheme = () => {
  const [isDarkMode, setIsDarkMode] = useState(false);

  const colors = {
    primary: '#1E40AF',
    primaryLight: '#3B82F6',
    secondary: '#059669',
    accent: '#F59E0B',
    background: isDarkMode ? '#0F172A' : '#F8FAFC',
    surface: isDarkMode ? '#1E293B' : '#FFFFFF',
    card: isDarkMode ? '#334155' : '#FFFFFF',
    text: isDarkMode ? '#F8FAFC' : '#1E293B',
    textSecondary: isDarkMode ? '#CBD5E1' : '#475569',
    textMuted: isDarkMode ? '#94A3B8' : '#64748B',
    border: isDarkMode ? '#475569' : '#E2E8F0',
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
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

  return { colors, isDarkMode, toggleTheme };
};

// Auth Hook
const useAuth = () => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  useEffect(() => {
    loadAuthData();
  }, []);

  const loadAuthData = async () => {
    try {
      const savedToken = await AsyncStorage.getItem('stadtwache_token');
      const savedUser = await AsyncStorage.getItem('stadtwache_user');
      
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
      }
    } catch (error) {
      console.error('Error loading auth data:', error);
    }
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    await AsyncStorage.removeItem('stadtwache_token');
    await AsyncStorage.removeItem('stadtwache_user');
    delete axios.defaults.headers.common['Authorization'];
  };

  return { user, token, logout };
};

export default function SettingsScreen() {
  const { colors, isDarkMode, toggleTheme } = useTheme();
  const { user, token, logout } = useAuth();
  const router = useRouter();
  
  const [profileData, setProfileData] = useState({
    username: '',
    phone: '',
    rank: '',
    department: '',
    service_number: '',
  });

  const [notifications, setNotifications] = useState(true);
  const [autoCheckIn, setAutoCheckIn] = useState(false);
  const [locationTracking, setLocationTracking] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    
    setProfileData({
      username: user.username || '',
      phone: user.phone || '',
      rank: user.rank || '',
      department: user.department || '',
      service_number: user.service_number || '',
    });
  }, [user]);

  const saveProfile = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      await axios.put(`${API_URL}/api/auth/profile`, profileData, config);
      
      Alert.alert('Erfolg', 'Profil wurde erfolgreich aktualisiert!');
    } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Fehler', 'Profil konnte nicht gespeichert werden');
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Abmelden',
      'Möchten Sie sich wirklich abmelden?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { 
          text: 'Abmelden', 
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/');
          }
        }
      ]
    );
  };

  const navigateToTab = (tabName) => {
    router.push(`/${tabName}`);
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      backgroundColor: colors.primary,
      paddingTop: 60,
      paddingBottom: 24,
      paddingHorizontal: 20,
    },
    headerTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(255, 255, 255, 0.15)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: 28,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    headerSubtitle: {
      fontSize: 16,
      color: 'rgba(255, 255, 255, 0.8)',
      fontWeight: '500',
      textAlign: 'center',
    },
    content: {
      flex: 1,
    },
    scrollContent: {
      padding: 20,
    },
    section: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 20,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    sectionTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
    },
    profileAvatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center',
      marginBottom: 16,
    },
    inputGroup: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 8,
    },
    input: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 16,
      color: colors.text,
    },
    settingItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    settingItemLast: {
      borderBottomWidth: 0,
    },
    settingLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
    },
    settingDescription: {
      fontSize: 14,
      color: colors.textMuted,
      marginTop: 4,
    },
    button: {
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 16,
    },
    buttonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    logoutButton: {
      backgroundColor: colors.error,
    },
    bottomNavigation: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingBottom: 20,
      paddingTop: 12,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 8,
    },
    bottomNavItem: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 12,
    },
    bottomNavText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
      marginTop: 6,
    },
    bottomNavTextActive: {
      color: colors.primary,
    },
    versionInfo: {
      alignItems: 'center',
      padding: 20,
    },
    versionText: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          
          <Text style={styles.headerTitle}>Einstellungen</Text>
          
          <View style={{ width: 44 }} />
        </View>
        
        <Text style={styles.headerSubtitle}>
          Profil und App-Einstellungen
        </Text>
      </View>

      {/* Content */}
      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        {/* Profile Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Profil</Text>
          
          <View style={styles.profileAvatar}>
            <Ionicons name="person" size={40} color="#FFFFFF" />
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Benutzername</Text>
            <TextInput
              style={styles.input}
              value={profileData.username}
              onChangeText={(text) => setProfileData(prev => ({ ...prev, username: text }))}
              placeholder="Max Mustermann"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Telefon</Text>
            <TextInput
              style={styles.input}
              value={profileData.phone}
              onChangeText={(text) => setProfileData(prev => ({ ...prev, phone: text }))}
              placeholder="+49 123 456789"
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Rang</Text>
            <TextInput
              style={styles.input}
              value={profileData.rank}
              onChangeText={(text) => setProfileData(prev => ({ ...prev, rank: text }))}
              placeholder="Polizeikommissar"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Abteilung</Text>
            <TextInput
              style={styles.input}
              value={profileData.department}
              onChangeText={(text) => setProfileData(prev => ({ ...prev, department: text }))}
              placeholder="Streifendienst"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Dienstnummer</Text>
            <TextInput
              style={styles.input}
              value={profileData.service_number}
              onChangeText={(text) => setProfileData(prev => ({ ...prev, service_number: text }))}
              placeholder="12345"
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={saveProfile}>
            <Text style={styles.buttonText}>Profil speichern</Text>
          </TouchableOpacity>
        </View>

        {/* App Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>App-Einstellungen</Text>
          
          <View style={styles.settingItem}>
            <View>
              <Text style={styles.settingLabel}>Dark Mode</Text>
              <Text style={styles.settingDescription}>
                Dunkles Design für die App aktivieren
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={isDarkMode ? '#FFFFFF' : colors.textMuted}
            />
          </View>

          <View style={styles.settingItem}>
            <View>
              <Text style={styles.settingLabel}>Benachrichtigungen</Text>
              <Text style={styles.settingDescription}>
                Push-Benachrichtigungen für wichtige Updates
              </Text>
            </View>
            <Switch
              value={notifications}
              onValueChange={setNotifications}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={notifications ? '#FFFFFF' : colors.textMuted}
            />
          </View>

          <View style={styles.settingItem}>
            <View>
              <Text style={styles.settingLabel}>Standortverfolgung</Text>
              <Text style={styles.settingDescription}>
                GPS-Position für Einsätze teilen
              </Text>
            </View>
            <Switch
              value={locationTracking}
              onValueChange={setLocationTracking}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={locationTracking ? '#FFFFFF' : colors.textMuted}
            />
          </View>

          <View style={styles.settingItem}>
            <View>
              <Text style={styles.settingLabel}>Sounds</Text>
              <Text style={styles.settingDescription}>
                Benachrichtigungstöne aktivieren
              </Text>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={setSoundEnabled}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={soundEnabled ? '#FFFFFF' : colors.textMuted}
            />
          </View>

          <View style={[styles.settingItem, styles.settingItemLast]}>
            <View>
              <Text style={styles.settingLabel}>Automatische Meldung</Text>
              <Text style={styles.settingDescription}>
                Automatischer Status-Check alle 30 Min
              </Text>
            </View>
            <Switch
              value={autoCheckIn}
              onValueChange={setAutoCheckIn}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={autoCheckIn ? '#FFFFFF' : colors.textMuted}
            />
          </View>
        </View>

        {/* User Info */}
        {user && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Benutzer-Info</Text>
            
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>E-Mail</Text>
              <Text style={[styles.settingDescription, { color: colors.text }]}>
                {user.email}
              </Text>
            </View>

            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Rolle</Text>
              <Text style={[styles.settingDescription, { color: colors.text }]}>
                {user.role === 'admin' ? 'Administrator' : 
                 user.role === 'police' ? 'Polizeibeamter' : 
                 user.role === 'community' ? 'Community Member' : 'Benutzer'}
              </Text>
            </View>

            <View style={[styles.settingItem, styles.settingItemLast]}>
              <Text style={styles.settingLabel}>Registriert seit</Text>
              <Text style={[styles.settingDescription, { color: colors.text }]}>
                {new Date(user.created_at).toLocaleDateString('de-DE')}
              </Text>
            </View>
          </View>
        )}

        {/* Logout Button */}
        <View style={styles.section}>
          <TouchableOpacity style={[styles.button, styles.logoutButton]} onPress={handleLogout}>
            <Text style={styles.buttonText}>Abmelden</Text>
          </TouchableOpacity>
        </View>

        {/* Version Info */}
        <View style={styles.versionInfo}>
          <Text style={styles.versionText}>
            Stadtwache v2.0{'\n'}
            Sicherheitsbehörde Schwelm{'\n'}
            © 2025 - Professionelle Polizei-App
          </Text>
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomNavigation}>
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('home')}>
          <Ionicons name="home" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Home</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('team')}>
          <Ionicons name="people" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Team</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('incidents')}>
          <Ionicons name="warning" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Vorfälle</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('database')}>
          <Ionicons name="search" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Datenbank</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('reports')}>
          <Ionicons name="document-text" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Berichte</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}