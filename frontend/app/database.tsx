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

export default function DatabaseScreen() {
  const { colors } = useTheme();
  const { user, token } = useAuth();
  const router = useRouter();
  
  const [persons, setPersons] = useState([]);
  const [filteredPersons, setFilteredPersons] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  
  // Statistics
  const [stats, setStats] = useState({
    total_persons: 0,
    missing_persons: 0,
    wanted_persons: 0,
    found_persons: 0,
  });
  
  // New Person Form
  const [personForm, setPersonForm] = useState({
    first_name: '',
    last_name: '',
    age: '',
    address: '',
    description: '',
    status: 'vermisst',
    priority: 'medium',
    last_seen_location: '',
    last_seen_date: '',
    contact_info: '',
    case_number: '',
  });

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    loadPersons();
    loadStats();
  }, [user]);

  useEffect(() => {
    filterPersons();
  }, [persons, searchQuery, statusFilter]);

  const loadPersons = async () => {
    setLoading(true);
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/persons`, config);
      setPersons(response.data);
    } catch (error) {
      console.error('Error loading persons:', error);
      setPersons([]);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/persons/stats/overview`, config);
      setStats(response.data);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const filterPersons = () => {
    let filtered = persons;

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(person => person.status === statusFilter);
    }

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(person => 
        person.first_name?.toLowerCase().includes(query) ||
        person.last_name?.toLowerCase().includes(query) ||
        person.case_number?.toLowerCase().includes(query) ||
        person.description?.toLowerCase().includes(query)
      );
    }

    setFilteredPersons(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPersons();
    await loadStats();
    setRefreshing(false);
  };

  const createPerson = async () => {
    if (!personForm.first_name || !personForm.last_name) {
      Alert.alert('Fehler', 'Bitte füllen Sie Vor- und Nachname aus');
      return;
    }

    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      const personData = {
        ...personForm,
        age: personForm.age ? parseInt(personForm.age) : null,
      };

      await axios.post(`${API_URL}/api/persons`, personData, config);
      
      Alert.alert('Erfolg', 'Person wurde erfolgreich hinzugefügt!');
      setShowCreateModal(false);
      setPersonForm({
        first_name: '',
        last_name: '',
        age: '',
        address: '',
        description: '',
        status: 'vermisst',
        priority: 'medium',
        last_seen_location: '',
        last_seen_date: '',
        contact_info: '',
        case_number: '',
      });
      
      await loadPersons();
      await loadStats();
    } catch (error) {
      console.error('Error creating person:', error);
      Alert.alert('Fehler', 'Person konnte nicht hinzugefügt werden');
    }
  };

  const updatePersonStatus = async (personId, newStatus) => {
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      await axios.put(`${API_URL}/api/persons/${personId}`, { status: newStatus }, config);
      
      Alert.alert('Erfolg', `Status wurde auf "${newStatus}" aktualisiert!`);
      await loadPersons();
      await loadStats();
      setShowDetailModal(false);
    } catch (error) {
      console.error('Error updating person status:', error);
      Alert.alert('Fehler', 'Status konnte nicht aktualisiert werden');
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
    searchContainer: {
      backgroundColor: colors.surface,
      margin: 16,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchInput: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colors.text,
      marginBottom: 12,
    },
    filterContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    filterButton: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    filterButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    filterButtonTextActive: {
      color: '#FFFFFF',
    },
    statsGrid: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      marginBottom: 16,
      gap: 12,
    },
    statCard: {
      flex: 1,
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 12,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    statNumber: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 4,
    },
    statLabel: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
      textAlign: 'center',
    },
    content: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingBottom: 100,
    },
    personCard: {
      backgroundColor: colors.surface,
      padding: 16,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.text,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    personHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 12,
    },
    personName: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    personDetail: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    personMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
    },
    personMetaText: {
      fontSize: 13,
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
      height: 80,
      textAlignVertical: 'top',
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
    actionButtonsContainer: {
      flexDirection: 'row',
      marginTop: 20,
      gap: 8,
    },
    actionButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: 'center',
    },
    foundButton: {
      backgroundColor: colors.success,
    },
    closedButton: {
      backgroundColor: colors.textMuted,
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

  const getStatusColor = (status) => {
    switch (status) {
      case 'vermisst': return colors.error;
      case 'gesucht': return colors.warning;
      case 'gefunden': return colors.success;
      case 'erledigt': return colors.textMuted;
      default: return colors.textMuted;
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'vermisst': return 'Vermisst';
      case 'gesucht': return 'Gesucht';
      case 'gefunden': return 'Gefunden';
      case 'erledigt': return 'Erledigt';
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
          
          <Text style={styles.headerTitle}>Personen-DB</Text>
          
          <TouchableOpacity style={styles.createButton} onPress={() => setShowCreateModal(true)}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        
        <Text style={styles.headerSubtitle}>
          Personen-Datenbank verwalten
        </Text>
      </View>

      {/* Search & Filter */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Name, Fallnummer oder Beschreibung suchen..."
          placeholderTextColor={colors.textMuted}
        />
        
        <View style={styles.filterContainer}>
          {['all', 'vermisst', 'gesucht', 'gefunden', 'erledigt'].map((filter) => (
            <TouchableOpacity
              key={filter}
              style={[
                styles.filterButton,
                statusFilter === filter && styles.filterButtonActive
              ]}
              onPress={() => setStatusFilter(filter)}
            >
              <Text style={[
                styles.filterButtonText,
                statusFilter === filter && styles.filterButtonTextActive
              ]}>
                {filter === 'all' ? 'Alle' : getStatusText(filter)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Statistics */}
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.total_persons}</Text>
          <Text style={styles.statLabel}>Gesamt</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: colors.error }]}>{stats.missing_persons}</Text>
          <Text style={styles.statLabel}>Vermisst</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: colors.warning }]}>{stats.wanted_persons}</Text>
          <Text style={styles.statLabel}>Gesucht</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: colors.success }]}>{stats.found_persons}</Text>
          <Text style={styles.statLabel}>Gefunden</Text>
        </View>
      </View>

      {/* Content */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {filteredPersons.length > 0 ? (
          filteredPersons.map((person) => (
            <TouchableOpacity
              key={person.id}
              style={styles.personCard}
              onPress={() => {
                setSelectedPerson(person);
                setShowDetailModal(true);
              }}
            >
              <View style={styles.personHeader}>
                <Text style={styles.personName}>
                  {person.first_name} {person.last_name}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(person.status) }]}>
                  <Text style={styles.statusText}>{getStatusText(person.status)}</Text>
                </View>
              </View>
              
              {person.age && (
                <Text style={styles.personDetail}>Alter: {person.age} Jahre</Text>
              )}
              
              {person.address && (
                <Text style={styles.personDetail}>Adresse: {person.address}</Text>
              )}
              
              {person.description && (
                <Text style={styles.personDetail} numberOfLines={2}>
                  {person.description}
                </Text>
              )}
              
              <View style={styles.personMeta}>
                <Ionicons name="time" size={14} color={colors.textMuted} />
                <Text style={styles.personMetaText}>
                  {new Date(person.created_at).toLocaleDateString('de-DE')}
                </Text>
              </View>
              
              {person.case_number && (
                <View style={styles.personMeta}>
                  <Ionicons name="document-text" size={14} color={colors.textMuted} />
                  <Text style={styles.personMetaText}>Fall: {person.case_number}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="search" size={64} color={colors.textMuted} />
            <Text style={styles.emptyStateText}>
              {searchQuery || statusFilter !== 'all' 
                ? 'Keine Personen gefunden' 
                : 'Keine Einträge in der Datenbank'}
            </Text>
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
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('incidents')}>
          <Ionicons name="warning" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Vorfälle</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem}>
          <Ionicons name="search" size={24} color={colors.primary} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Datenbank</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('reports')}>
          <Ionicons name="document-text" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Berichte</Text>
        </TouchableOpacity>
      </View>

      {/* Create Person Modal */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Person hinzufügen</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Vorname *</Text>
                <TextInput
                  style={styles.input}
                  value={personForm.first_name}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, first_name: text }))}
                  placeholder="Max"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Nachname *</Text>
                <TextInput
                  style={styles.input}
                  value={personForm.last_name}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, last_name: text }))}
                  placeholder="Mustermann"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Alter</Text>
                <TextInput
                  style={styles.input}
                  value={personForm.age}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, age: text }))}
                  placeholder="25"
                  keyboardType="numeric"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Adresse</Text>
                <TextInput
                  style={styles.input}
                  value={personForm.address}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, address: text }))}
                  placeholder="Straße, Hausnummer, Stadt"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Beschreibung</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={personForm.description}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, description: text }))}
                  placeholder="Detaillierte Beschreibung..."
                  multiline
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Fallnummer</Text>
                <TextInput
                  style={styles.input}
                  value={personForm.case_number}
                  onChangeText={(text) => setPersonForm(prev => ({ ...prev, case_number: text }))}
                  placeholder="2025-001"
                />
              </View>

              <TouchableOpacity style={styles.modalButton} onPress={createPerson}>
                <Text style={styles.modalButtonText}>Person hinzufügen</Text>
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

      {/* Person Detail Modal */}
      <Modal visible={showDetailModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Person Details</Text>
              
              {selectedPerson && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Name</Text>
                    <Text style={styles.input}>
                      {selectedPerson.first_name} {selectedPerson.last_name}
                    </Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Status</Text>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(selectedPerson.status) }]}>
                      <Text style={styles.statusText}>{getStatusText(selectedPerson.status)}</Text>
                    </View>
                  </View>

                  {selectedPerson.age && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Alter</Text>
                      <Text style={styles.input}>{selectedPerson.age} Jahre</Text>
                    </View>
                  )}

                  {selectedPerson.address && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Adresse</Text>
                      <Text style={styles.input}>{selectedPerson.address}</Text>
                    </View>
                  )}

                  {selectedPerson.description && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Beschreibung</Text>
                      <Text style={[styles.input, styles.textArea]}>{selectedPerson.description}</Text>
                    </View>
                  )}

                  {selectedPerson.case_number && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Fallnummer</Text>
                      <Text style={styles.input}>{selectedPerson.case_number}</Text>
                    </View>
                  )}

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Erstellt am</Text>
                    <Text style={styles.input}>
                      {new Date(selectedPerson.created_at).toLocaleString('de-DE')}
                    </Text>
                  </View>

                  {selectedPerson.status !== 'erledigt' && (
                    <View style={styles.actionButtonsContainer}>
                      {selectedPerson.status === 'vermisst' && (
                        <TouchableOpacity 
                          style={[styles.actionButton, styles.foundButton]} 
                          onPress={() => updatePersonStatus(selectedPerson.id, 'gefunden')}
                        >
                          <Text style={styles.modalButtonText}>Als gefunden markieren</Text>
                        </TouchableOpacity>
                      )}
                      
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.closedButton]} 
                        onPress={() => updatePersonStatus(selectedPerson.id, 'erledigt')}
                      >
                        <Text style={[styles.modalButtonText, { color: colors.surface }]}>Fall abschließen</Text>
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