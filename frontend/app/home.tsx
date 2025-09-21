import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const { width } = Dimensions.get('window');
const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:8001";

// Theme Hook (simplified)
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

  return { colors, isDarkMode };
};

// Auth Hook (simplified)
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

export default function HomeScreen() {
  const { colors } = useTheme();
  const { user, token, logout } = useAuth();
  const router = useRouter();
  
  const [stats, setStats] = useState({ incidents: 0, officers: 0, messages: 0 });
  const [recentIncidents, setRecentIncidents] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    loadData();
  }, [user]);

  const loadData = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};

      // Load incidents
      const incidentsResponse = await axios.get(`${API_URL}/api/incidents`, config);
      setRecentIncidents(incidentsResponse.data.slice(0, 5)); // Show last 5 incidents

      // Load stats
      if (user?.role === 'admin') {
        const statsResponse = await axios.get(`${API_URL}/api/admin/stats`, config);
        setStats({
          incidents: statsResponse.data.total_incidents,
          officers: statsResponse.data.total_users,
          messages: statsResponse.data.total_messages
        });
      } else {
        setStats(prev => ({
          ...prev,
          incidents: incidentsResponse.data.length
        }));
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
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
    headerTitle: {
      fontSize: 28,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    headerSubtitle: {
      fontSize: 16,
      color: 'rgba(255, 255, 255, 0.8)',
      fontWeight: '500',
    },
    profileButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(255, 255, 255, 0.15)',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    userInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    userText: {
      marginLeft: 12,
    },
    userName: {
      fontSize: 18,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    userRole: {
      fontSize: 14,
      color: 'rgba(255, 255, 255, 0.8)',
      fontWeight: '500',
    },
    content: {
      flex: 1,
    },
    scrollContent: {
      padding: 20,
    },
    statsGrid: {
      flexDirection: 'row',
      marginBottom: 32,
      gap: 16,
    },
    statCard: {
      flex: 1,
      backgroundColor: colors.surface,
      padding: 20,
      borderRadius: 16,
      alignItems: 'center',
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statIcon: {
      marginBottom: 8,
    },
    statNumber: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 4,
    },
    statLabel: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '600',
      textAlign: 'center',
    },
    sectionTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 16,
    },
    quickActionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 16,
      marginBottom: 32,
    },
    quickActionCard: {
      width: (width - 56) / 2,
      backgroundColor: colors.surface,
      padding: 20,
      borderRadius: 16,
      alignItems: 'center',
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickActionIcon: {
      marginBottom: 12,
    },
    quickActionText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      textAlign: 'center',
    },
    incidentCard: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    incidentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 8,
    },
    incidentTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      flex: 1,
      marginRight: 8,
    },
    priorityBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#FFFFFF',
    },
    incidentMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
    },
    incidentMetaText: {
      fontSize: 14,
      color: colors.textMuted,
      marginLeft: 6,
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
    modalContainer: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContent: {
      width: width - 40,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 24,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 20,
      textAlign: 'center',
    },
    modalButton: {
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 16,
    },
    modalButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
    },
    modalCloseButton: {
      backgroundColor: colors.textMuted,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 12,
    },
  });

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return colors.error;
      case 'medium': return colors.warning;
      case 'low': return colors.success;
      default: return colors.textMuted;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Modern Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Stadtwache</Text>
            <Text style={styles.headerSubtitle}>Übersicht</Text>
          </View>
          <TouchableOpacity 
            style={styles.profileButton} 
            onPress={() => setShowProfileModal(true)}
          >
            <Ionicons name="person" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        
        <View style={styles.userInfo}>
          <Ionicons name="shield-checkmark" size={24} color="#FFFFFF" />
          <View style={styles.userText}>
            <Text style={styles.userName}>{user?.username || 'Benutzer'}</Text>
            <Text style={styles.userRole}>
              {user?.role === 'admin' ? 'Administrator' : 
               user?.role === 'police' ? 'Polizeibeamter' : 
               user?.role === 'community' ? 'Community Member' : 'Benutzer'}
            </Text>
          </View>
        </View>
      </View>

      {/* Content */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Statistics Cards */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Ionicons name="alert-circle" size={32} color={colors.error} style={styles.statIcon} />
            <Text style={styles.statNumber}>{stats.incidents}</Text>
            <Text style={styles.statLabel}>Aktive{'\n'}Vorfälle</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="people" size={32} color={colors.primary} style={styles.statIcon} />
            <Text style={styles.statNumber}>{stats.officers}</Text>
            <Text style={styles.statLabel}>Beamte{'\n'}im Dienst</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="chatbubbles" size={32} color={colors.success} style={styles.statIcon} />
            <Text style={styles.statNumber}>{stats.messages}</Text>
            <Text style={styles.statLabel}>Nachrichten{'\n'}heute</Text>
          </View>
        </View>

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>Schnellzugriff</Text>
        <View style={styles.quickActionsGrid}>
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => navigateToTab('incidents')}
          >
            <Ionicons name="warning" size={28} color={colors.error} style={styles.quickActionIcon} />
            <Text style={styles.quickActionText}>Neuer Vorfall</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => navigateToTab('team')}
          >
            <Ionicons name="people" size={28} color={colors.primary} style={styles.quickActionIcon} />
            <Text style={styles.quickActionText}>Team Status</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => navigateToTab('database')}
          >
            <Ionicons name="search" size={28} color={colors.accent} style={styles.quickActionIcon} />
            <Text style={styles.quickActionText}>Personen DB</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => navigateToTab('reports')}
          >
            <Ionicons name="document-text" size={28} color={colors.success} style={styles.quickActionIcon} />
            <Text style={styles.quickActionText}>Berichte</Text>
          </TouchableOpacity>
        </View>

        {/* Recent Incidents */}
        <Text style={styles.sectionTitle}>Aktuelle Vorfälle</Text>
        {recentIncidents.length > 0 ? (
          recentIncidents.map((incident) => (
            <TouchableOpacity 
              key={incident.id} 
              style={styles.incidentCard}
              onPress={() => navigateToTab('incidents')}
            >
              <View style={styles.incidentHeader}>
                <Text style={styles.incidentTitle}>{incident.title}</Text>
                <View style={[styles.priorityBadge, { backgroundColor: getPriorityColor(incident.priority) }]}>
                  <Text style={styles.priorityText}>
                    {incident.priority === 'high' ? 'HOCH' : 
                     incident.priority === 'medium' ? 'MITTEL' : 'NIEDRIG'}
                  </Text>
                </View>
              </View>
              <View style={styles.incidentMeta}>
                <Ionicons name="location" size={16} color={colors.textMuted} />
                <Text style={styles.incidentMetaText}>{incident.address}</Text>
              </View>
              <View style={styles.incidentMeta}>
                <Ionicons name="time" size={16} color={colors.textMuted} />
                <Text style={styles.incidentMetaText}>
                  {new Date(incident.created_at).toLocaleString('de-DE')}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.incidentCard}>
            <Text style={[styles.incidentTitle, { textAlign: 'center', color: colors.textMuted }]}>
              Keine aktuellen Vorfälle
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomNavigation}>
        <TouchableOpacity style={styles.bottomNavItem}>
          <Ionicons name="home" size={24} color={colors.primary} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Home</Text>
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

      {/* Profile Modal */}
      <Modal visible={showProfileModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Benutzerprofil</Text>
            
            <View style={[styles.userInfo, { backgroundColor: colors.background }]}>
              <Ionicons name="person-circle" size={32} color={colors.primary} />
              <View style={styles.userText}>
                <Text style={[styles.userName, { color: colors.text }]}>{user?.username}</Text>
                <Text style={[styles.userRole, { color: colors.textMuted }]}>{user?.role}</Text>
              </View>
            </View>
            
            <TouchableOpacity style={styles.modalButton} onPress={() => navigateToTab('settings')}>
              <Text style={styles.modalButtonText}>Einstellungen</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.modalButton} onPress={handleLogout}>
              <Text style={styles.modalButtonText}>Abmelden</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.modalCloseButton} 
              onPress={() => setShowProfileModal(false)}
            >
              <Text style={[styles.modalButtonText, { color: colors.surface }]}>Schließen</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}