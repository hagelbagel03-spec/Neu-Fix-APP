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
  const colors = {
    primary: '#1E40AF',
    primaryLight: '#3B82F6',
    secondary: '#059669',
    accent: '#F59E0B',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    text: '#1E293B',
    textSecondary: '#475569',
    textMuted: '#64748B',
    border: '#E2E8F0',
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
  };
  return { colors };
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

  return { user, token };
};

export default function TeamScreen() {
  const { colors } = useTheme();
  const { user, token } = useAuth();
  const router = useRouter();
  
  const [usersByStatus, setUsersByStatus] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showUserDetailModal, setShowUserDetailModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [showSOSModal, setShowSOSModal] = useState(false);

  // New User Form
  const [newUserData, setNewUserData] = useState({
    email: '',
    username: '',
    password: '',
    role: 'police',
    badge_number: '',
    department: '',
    phone: '',
    rank: '',
  });

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    loadUsersByStatus();
  }, [user]);

  const loadUsersByStatus = async () => {
    setLoading(true);
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/users/by-status`, config);
      setUsersByStatus(response.data);
    } catch (error) {
      console.error('Error loading team data:', error);
      setUsersByStatus({});
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUsersByStatus();
    setRefreshing(false);
  };

  const sendSOSAlarm = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      const emergencyData = {
        type: 'sos_alarm',
        message: `🚨 NOTFALL-ALARM von ${user?.username}`,
        sender_id: user?.id,
        sender_name: user?.username,
        timestamp: new Date().toISOString(),
        priority: 'critical'
      };

      await axios.post(`${API_URL}/api/emergency/broadcast`, emergencyData, config);
      setShowSOSModal(false);
      Alert.alert('🚨 SOS-ALARM GESENDET!', 'Alle Team-Mitglieder wurden alarmiert!');
      
    } catch (error) {
      console.error('❌ SOS-Alarm Fehler:', error);
      Alert.alert('❌ Fehler', 'SOS-Alarm konnte nicht gesendet werden');
    }
  };

  const addNewUser = async () => {
    if (!newUserData.email || !newUserData.username || !newUserData.password) {
      Alert.alert('Fehler', 'Bitte füllen Sie alle Pflichtfelder aus');
      return;
    }

    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      await axios.post(`${API_URL}/api/auth/register`, newUserData, config);
      
      Alert.alert('Erfolg', 'Neuer Benutzer wurde erfolgreich hinzugefügt!');
      setShowAddUserModal(false);
      setNewUserData({
        email: '',
        username: '',
        password: '',
        role: 'police',
        badge_number: '',
        department: '',
        phone: '',
        rank: '',
      });
      
      await loadUsersByStatus();
    } catch (error) {
      console.error('Error adding user:', error);
      Alert.alert('Fehler', 'Benutzer konnte nicht hinzugefügt werden');
    }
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
    sosButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.error,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 4,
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
    statusSection: {
      marginBottom: 32,
    },
    statusHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    statusTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
    },
    statusCount: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
    },
    statusCountText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    userCard: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 12,
      marginBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    userAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 16,
    },
    userInfo: {
      flex: 1,
    },
    userName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },
    userDetails: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 2,
    },
    onlineIndicator: {
      width: 12,
      height: 12,
      borderRadius: 6,
      marginLeft: 8,
    },
    addButton: {
      backgroundColor: colors.primary,
      paddingVertical: 16,
      paddingHorizontal: 24,
      borderRadius: 12,
      alignItems: 'center',
      marginVertical: 20,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    addButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '600',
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
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContent: {
      width: width - 40,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 24,
      maxHeight: '80%',
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 20,
      textAlign: 'center',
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
    sosModalContent: {
      alignItems: 'center',
      padding: 32,
    },
    sosIcon: {
      marginBottom: 20,
    },
    sosTitle: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.error,
      marginBottom: 16,
      textAlign: 'center',
    },
    sosText: {
      fontSize: 16,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: 32,
      lineHeight: 24,
    },
    sosButtonLarge: {
      backgroundColor: colors.error,
      paddingVertical: 20,
      paddingHorizontal: 32,
      borderRadius: 16,
      alignItems: 'center',
      width: '100%',
      marginBottom: 16,
    },
    sosButtonText: {
      color: '#FFFFFF',
      fontSize: 18,
      fontWeight: '700',
    },
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'Im Dienst': return colors.success;
      case 'Pause': return colors.warning;
      case 'Einsatz': return colors.error;
      case 'Streife': return colors.primary;
      default: return colors.textMuted;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          
          <Text style={styles.headerTitle}>Team Status</Text>
          
          <TouchableOpacity style={styles.sosButton} onPress={() => setShowSOSModal(true)}>
            <Ionicons name="warning" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        
        <Text style={styles.headerSubtitle}>
          Aktueller Status aller Team-Mitglieder
        </Text>
      </View>

      {/* Content */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {Object.entries(usersByStatus).map(([status, users]) => (
          <View key={status} style={styles.statusSection}>
            <View style={styles.statusHeader}>
              <Text style={styles.statusTitle}>{status}</Text>
              <View style={styles.statusCount}>
                <Text style={styles.statusCountText}>{users.length}</Text>
              </View>
            </View>
            
            {users.map((teamUser) => (
              <TouchableOpacity
                key={teamUser.id}
                style={styles.userCard}
                onPress={() => {
                  setSelectedUser(teamUser);
                  setShowUserDetailModal(true);
                }}
              >
                <View style={styles.userAvatar}>
                  <Ionicons name="person" size={24} color="#FFFFFF" />
                </View>
                
                <View style={styles.userInfo}>
                  <Text style={styles.userName}>{teamUser.username}</Text>
                  <Text style={styles.userDetails}>
                    {teamUser.rank && `${teamUser.rank} • `}
                    {teamUser.department || 'Allgemein'}
                  </Text>
                  <Text style={styles.userDetails}>
                    {teamUser.assigned_district && `Bezirk: ${teamUser.assigned_district} • `}
                    {teamUser.patrol_team || 'Kein Team'}
                  </Text>
                </View>
                
                <View 
                  style={[
                    styles.onlineIndicator, 
                    { backgroundColor: teamUser.is_online ? colors.success : colors.textMuted }
                  ]} 
                />
              </TouchableOpacity>
            ))}
          </View>
        ))}

        {user?.role === 'admin' && (
          <TouchableOpacity style={styles.addButton} onPress={() => setShowAddUserModal(true)}>
            <Text style={styles.addButtonText}>+ Neuen Benutzer hinzufügen</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomNavigation}>
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('home')}>
          <Ionicons name="home" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Home</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem}>
          <Ionicons name="people" size={24} color={colors.primary} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Team</Text>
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

      {/* Add User Modal */}
      <Modal visible={showAddUserModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Neuen Benutzer hinzufügen</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>E-Mail *</Text>
                <TextInput
                  style={styles.input}
                  value={newUserData.email}
                  onChangeText={(text) => setNewUserData(prev => ({ ...prev, email: text }))}
                  placeholder="benutzer@stadtwache.de"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Benutzername *</Text>
                <TextInput
                  style={styles.input}
                  value={newUserData.username}
                  onChangeText={(text) => setNewUserData(prev => ({ ...prev, username: text }))}
                  placeholder="Max Mustermann"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Passwort *</Text>
                <TextInput
                  style={styles.input}
                  value={newUserData.password}
                  onChangeText={(text) => setNewUserData(prev => ({ ...prev, password: text }))}
                  placeholder="Sicheres Passwort"
                  secureTextEntry
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Dienstnummer</Text>
                <TextInput
                  style={styles.input}
                  value={newUserData.badge_number}
                  onChangeText={(text) => setNewUserData(prev => ({ ...prev, badge_number: text }))}
                  placeholder="12345"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Abteilung</Text>
                <TextInput
                  style={styles.input}
                  value={newUserData.department}
                  onChangeText={(text) => setNewUserData(prev => ({ ...prev, department: text }))}
                  placeholder="Streifendienst"
                />
              </View>

              <TouchableOpacity style={styles.modalButton} onPress={addNewUser}>
                <Text style={styles.modalButtonText}>Benutzer hinzufügen</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.modalCloseButton} 
                onPress={() => setShowAddUserModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.surface }]}>Abbrechen</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* User Detail Modal */}
      <Modal visible={showUserDetailModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Benutzer Details</Text>
            
            {selectedUser && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Name</Text>
                  <Text style={styles.input}>{selectedUser.username}</Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Status</Text>
                  <Text style={[styles.input, { color: getStatusColor(selectedUser.status) }]}>
                    {selectedUser.status}
                  </Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Rang</Text>
                  <Text style={styles.input}>{selectedUser.rank || 'Nicht angegeben'}</Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Abteilung</Text>
                  <Text style={styles.input}>{selectedUser.department || 'Nicht angegeben'}</Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Bezirk</Text>
                  <Text style={styles.input}>{selectedUser.assigned_district || 'Nicht zugewiesen'}</Text>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Team</Text>
                  <Text style={styles.input}>{selectedUser.patrol_team || 'Nicht zugewiesen'}</Text>
                </View>
              </>
            )}
            
            <TouchableOpacity 
              style={styles.modalCloseButton} 
              onPress={() => setShowUserDetailModal(false)}
            >
              <Text style={[styles.modalButtonText, { color: colors.surface }]}>Schließen</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* SOS Alert Modal */}
      <Modal visible={showSOSModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.sosModalContent}>
              <Ionicons name="warning" size={64} color={colors.error} style={styles.sosIcon} />
              
              <Text style={styles.sosTitle}>SOS-ALARM</Text>
              
              <Text style={styles.sosText}>
                Sind Sie sicher, dass Sie einen Notfall-Alarm an alle Team-Mitglieder senden möchten?
                {'\n\n'}
                Alle verfügbaren Beamten werden sofort benachrichtigt.
              </Text>
              
              <TouchableOpacity style={styles.sosButtonLarge} onPress={sendSOSAlarm}>
                <Text style={styles.sosButtonText}>🚨 NOTFALL-ALARM SENDEN</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.modalCloseButton} 
                onPress={() => setShowSOSModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.surface }]}>Abbrechen</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}