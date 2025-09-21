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
import * as Location from 'expo-location';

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

export default function IncidentsScreen() {
  const { colors } = useTheme();
  const { user, token } = useAuth();
  const router = useRouter();
  
  const [incidents, setIncidents] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState(null);
  
  // New Incident Form
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    address: '',
    location: null,
  });

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    loadIncidents();
  }, [user]);

  const loadIncidents = async () => {
    setLoading(true);
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/incidents`, config);
      setIncidents(response.data);
    } catch (error) {
      console.error('Error loading incidents:', error);
      setIncidents([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadIncidents();
    setRefreshing(false);
  };

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Berechtigung verweigert', 'GPS-Zugriff ist für die Standortermittlung erforderlich.');
        return null;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      return {
        lat: location.coords.latitude,
        lng: location.coords.longitude,
      };
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('Fehler', 'Standort konnte nicht ermittelt werden.');
      return null;
    }
  };

  const createIncident = async () => {
    if (!incidentForm.title || !incidentForm.description) {
      Alert.alert('Fehler', 'Bitte füllen Sie Titel und Beschreibung aus');
      return;
    }

    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      // Get current location
      const currentLocation = await getCurrentLocation();
      
      const incidentData = {
        title: incidentForm.title,
        description: incidentForm.description,
        priority: incidentForm.priority,
        address: incidentForm.address || 'Nicht angegeben',
        location: currentLocation || { lat: 51.2879, lng: 7.2954 }, // Default: Schwelm
        images: [], // Could be extended for photo upload
      };

      await axios.post(`${API_URL}/api/incidents`, incidentData, config);
      
      Alert.alert('Erfolg', 'Vorfall wurde erfolgreich gemeldet!');
      setShowCreateModal(false);
      setIncidentForm({
        title: '',
        description: '',
        priority: 'medium',
        address: '',
        location: null,
      });
      
      await loadIncidents();
    } catch (error) {
      console.error('Error creating incident:', error);
      Alert.alert('Fehler', 'Vorfall konnte nicht gemeldet werden');
    }
  };

  const assignIncident = async (incidentId) => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      await axios.put(`${API_URL}/api/incidents/${incidentId}/assign`, {}, config);
      
      Alert.alert('Erfolg', 'Vorfall wurde Ihnen zugewiesen!');
      await loadIncidents();
      setShowDetailModal(false);
    } catch (error) {
      console.error('Error assigning incident:', error);
      Alert.alert('Fehler', 'Vorfall konnte nicht zugewiesen werden');
    }
  };

  const completeIncident = async (incidentId) => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      await axios.put(`${API_URL}/api/incidents/${incidentId}/complete`, {}, config);
      
      Alert.alert('Erfolg', 'Vorfall wurde als erledigt markiert und archiviert!');
      await loadIncidents();
      setShowDetailModal(false);
    } catch (error) {
      console.error('Error completing incident:', error);
      Alert.alert('Fehler', 'Vorfall konnte nicht abgeschlossen werden');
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
    createButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.success,
      justifyContent: 'center',
      alignItems: 'center',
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
    incidentCard: {
      backgroundColor: colors.surface,
      padding: 20,
      borderRadius: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 4,
    },
    incidentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 12,
    },
    incidentTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
      marginRight: 12,
    },
    priorityBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    incidentDescription: {
      fontSize: 16,
      color: colors.textSecondary,
      marginBottom: 16,
      lineHeight: 24,
    },
    incidentMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    incidentMetaText: {
      fontSize: 14,
      color: colors.textMuted,
      marginLeft: 8,
    },
    statusBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      marginTop: 8,
    },
    statusText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#FFFFFF',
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
    textArea: {
      height: 100,
      textAlignVertical: 'top',
    },
    priorityContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    priorityButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      marginHorizontal: 4,
    },
    priorityButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    priorityButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    priorityButtonTextActive: {
      color: '#FFFFFF',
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
    actionButton: {
      backgroundColor: colors.primary,
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 16,
      marginHorizontal: 4,
      flex: 1,
    },
    completeButton: {
      backgroundColor: colors.success,
    },
    actionButtonText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
    actionButtonsContainer: {
      flexDirection: 'row',
      marginTop: 16,
    },
    emptyState: {
      alignItems: 'center',
      padding: 40,
    },
    emptyStateText: {
      fontSize: 18,
      color: colors.textMuted,
      marginTop: 16,
      textAlign: 'center',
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

  const getStatusColor = (status) => {
    switch (status) {
      case 'open': return colors.error;
      case 'in_progress': return colors.warning;
      case 'closed': return colors.success;
      default: return colors.textMuted;
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'open': return 'Offen';
      case 'in_progress': return 'In Bearbeitung';
      case 'closed': return 'Abgeschlossen';
      default: return status;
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
          
          <Text style={styles.headerTitle}>Vorfälle</Text>
          
          <TouchableOpacity style={styles.createButton} onPress={() => setShowCreateModal(true)}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        
        <Text style={styles.headerSubtitle}>
          Aktuelle Vorfälle verwalten und melden
        </Text>
      </View>

      {/* Content */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {incidents.length > 0 ? (
          incidents.map((incident) => (
            <TouchableOpacity
              key={incident.id}
              style={styles.incidentCard}
              onPress={() => {
                setSelectedIncident(incident);
                setShowDetailModal(true);
              }}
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
              
              <Text style={styles.incidentDescription}>{incident.description}</Text>
              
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
              
              {incident.assigned_to_name && (
                <View style={styles.incidentMeta}>
                  <Ionicons name="person" size={16} color={colors.textMuted} />
                  <Text style={styles.incidentMetaText}>Zugewiesen: {incident.assigned_to_name}</Text>
                </View>
              )}
              
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(incident.status) }]}>
                <Text style={styles.statusText}>{getStatusText(incident.status)}</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="checkmark-circle" size={64} color={colors.success} />
            <Text style={styles.emptyStateText}>Keine aktiven Vorfälle</Text>
          </View>
        )}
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
        
        <TouchableOpacity style={styles.bottomNavItem}>
          <Ionicons name="warning" size={24} color={colors.primary} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Vorfälle</Text>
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

      {/* Create Incident Modal */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Neuen Vorfall melden</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Titel *</Text>
                <TextInput
                  style={styles.input}
                  value={incidentForm.title}
                  onChangeText={(text) => setIncidentForm(prev => ({ ...prev, title: text }))}
                  placeholder="Kurze Beschreibung des Vorfalls"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Beschreibung *</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={incidentForm.description}
                  onChangeText={(text) => setIncidentForm(prev => ({ ...prev, description: text }))}
                  placeholder="Detaillierte Beschreibung..."
                  multiline
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Adresse</Text>
                <TextInput
                  style={styles.input}
                  value={incidentForm.address}
                  onChangeText={(text) => setIncidentForm(prev => ({ ...prev, address: text }))}
                  placeholder="Straße, Hausnummer, Stadt"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Priorität</Text>
                <View style={styles.priorityContainer}>
                  {['low', 'medium', 'high'].map((priority) => (
                    <TouchableOpacity
                      key={priority}
                      style={[
                        styles.priorityButton,
                        incidentForm.priority === priority && styles.priorityButtonActive
                      ]}
                      onPress={() => setIncidentForm(prev => ({ ...prev, priority }))}
                    >
                      <Text style={[
                        styles.priorityButtonText,
                        incidentForm.priority === priority && styles.priorityButtonTextActive
                      ]}>
                        {priority === 'low' ? 'Niedrig' : priority === 'medium' ? 'Mittel' : 'Hoch'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity style={styles.modalButton} onPress={createIncident}>
                <Text style={styles.modalButtonText}>Vorfall melden</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.modalCloseButton} 
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.surface }]}>Abbrechen</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Incident Detail Modal */}
      <Modal visible={showDetailModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Vorfall Details</Text>
              
              {selectedIncident && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Titel</Text>
                    <Text style={styles.input}>{selectedIncident.title}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Beschreibung</Text>
                    <Text style={[styles.input, styles.textArea]}>{selectedIncident.description}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Adresse</Text>
                    <Text style={styles.input}>{selectedIncident.address}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Priorität</Text>
                    <View style={[styles.priorityBadge, { backgroundColor: getPriorityColor(selectedIncident.priority) }]}>
                      <Text style={styles.priorityText}>
                        {selectedIncident.priority === 'high' ? 'HOCH' : 
                         selectedIncident.priority === 'medium' ? 'MITTEL' : 'NIEDRIG'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Status</Text>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(selectedIncident.status) }]}>
                      <Text style={styles.statusText}>{getStatusText(selectedIncident.status)}</Text>
                    </View>
                  </View>

                  {selectedIncident.assigned_to_name && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Zugewiesen an</Text>
                      <Text style={styles.input}>{selectedIncident.assigned_to_name}</Text>
                    </View>
                  )}

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Erstellt am</Text>
                    <Text style={styles.input}>
                      {new Date(selectedIncident.created_at).toLocaleString('de-DE')}
                    </Text>
                  </View>

                  {selectedIncident.status !== 'closed' && (
                    <View style={styles.actionButtonsContainer}>
                      {!selectedIncident.assigned_to && (
                        <TouchableOpacity 
                          style={styles.actionButton} 
                          onPress={() => assignIncident(selectedIncident.id)}
                        >
                          <Text style={styles.actionButtonText}>Zuweisen</Text>
                        </TouchableOpacity>
                      )}
                      
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.completeButton]} 
                        onPress={() => completeIncident(selectedIncident.id)}
                      >
                        <Text style={styles.actionButtonText}>Abschließen</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
              
              <TouchableOpacity 
                style={styles.modalCloseButton} 
                onPress={() => setShowDetailModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: colors.surface }]}>Schließen</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}