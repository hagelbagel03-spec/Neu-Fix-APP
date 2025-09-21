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

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { user, token } = useAuth();
  const router = useRouter();
  
  const [reports, setReports] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [editingReport, setEditingReport] = useState(null);
  
  // New Report Form
  const [reportForm, setReportForm] = useState({
    title: '',
    content: '',
    shift_date: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    loadReports();
  }, [user]);

  const loadReports = async () => {
    setLoading(true);
    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      const response = await axios.get(`${API_URL}/api/reports`, config);
      setReports(response.data);
    } catch (error) {
      console.error('Error loading reports:', error);
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadReports();
    setRefreshing(false);
  };

  const createOrUpdateReport = async () => {
    if (!reportForm.title || !reportForm.content) {
      Alert.alert('Fehler', 'Bitte füllen Sie Titel und Inhalt aus');
      return;
    }

    try {
      const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      
      if (editingReport) {
        // Update existing report
        await axios.put(`${API_URL}/api/reports/${editingReport.id}`, reportForm, config);
        Alert.alert('Erfolg', 'Bericht wurde erfolgreich aktualisiert!');
      } else {
        // Create new report
        await axios.post(`${API_URL}/api/reports`, reportForm, config);
        Alert.alert('Erfolg', 'Bericht wurde erfolgreich erstellt!');
      }
      
      setShowCreateModal(false);
      setEditingReport(null);
      setReportForm({
        title: '',
        content: '',
        shift_date: new Date().toISOString().split('T')[0],
      });
      
      await loadReports();
    } catch (error) {
      console.error('Error saving report:', error);
      Alert.alert('Fehler', 'Bericht konnte nicht gespeichert werden');
    }
  };

  const editReport = (report) => {
    setEditingReport(report);
    setReportForm({
      title: report.title,
      content: report.content,
      shift_date: report.shift_date,
    });
    setShowCreateModal(true);
  };

  const deleteReport = async (reportId) => {
    Alert.alert(
      'Bericht löschen',
      'Möchten Sie diesen Bericht wirklich löschen?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { 
          text: 'Löschen', 
          style: 'destructive',
          onPress: async () => {
            try {
              const config = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
              await axios.delete(`${API_URL}/api/reports/${reportId}`, config);
              Alert.alert('Erfolg', 'Bericht wurde gelöscht');
              await loadReports();
              setShowDetailModal(false);
            } catch (error) {
              console.error('Error deleting report:', error);
              Alert.alert('Fehler', 'Bericht konnte nicht gelöscht werden');
            }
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
    reportCard: {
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
    reportHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 12,
    },
    reportTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
      marginRight: 12,
    },
    reportDate: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    reportContent: {
      fontSize: 16,
      color: colors.textSecondary,
      marginBottom: 16,
      lineHeight: 24,
    },
    reportMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    reportMetaText: {
      fontSize: 14,
      color: colors.textMuted,
      marginLeft: 8,
    },
    statusBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.success,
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
      height: 150,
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
    editButton: {
      backgroundColor: colors.primary,
    },
    deleteButton: {
      backgroundColor: colors.error,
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
      case 'draft': return colors.textMuted;
      case 'submitted': return colors.primary;
      case 'reviewed': return colors.success;
      case 'archived': return colors.accent;
      default: return colors.success;
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'draft': return 'Entwurf';
      case 'submitted': return 'Eingereicht';
      case 'reviewed': return 'Überprüft';
      case 'archived': return 'Archiviert';
      default: return 'Abgeschlossen';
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
          
          <Text style={styles.headerTitle}>Berichte</Text>
          
          <TouchableOpacity style={styles.createButton} onPress={() => setShowCreateModal(true)}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        
        <Text style={styles.headerSubtitle}>
          Schichtberichte verwalten und erstellen
        </Text>
      </View>

      {/* Content */}
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {reports.length > 0 ? (
          reports.map((report) => (
            <TouchableOpacity
              key={report.id}
              style={styles.reportCard}
              onPress={() => {
                setSelectedReport(report);
                setShowDetailModal(true);
              }}
            >
              <View style={styles.reportHeader}>
                <Text style={styles.reportTitle}>{report.title}</Text>
                <Text style={styles.reportDate}>{report.shift_date}</Text>
              </View>
              
              <Text style={styles.reportContent} numberOfLines={3}>
                {report.content}
              </Text>
              
              <View style={styles.reportMeta}>
                <Ionicons name="person" size={16} color={colors.textMuted} />
                <Text style={styles.reportMetaText}>Erstellt von: {report.author_name}</Text>
              </View>
              
              <View style={styles.reportMeta}>
                <Ionicons name="time" size={16} color={colors.textMuted} />
                <Text style={styles.reportMetaText}>
                  {new Date(report.created_at).toLocaleString('de-DE')}
                </Text>
              </View>
              
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(report.status) }]}>
                <Text style={styles.statusText}>{getStatusText(report.status)}</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="document-text" size={64} color={colors.textMuted} />
            <Text style={styles.emptyStateText}>Keine Berichte vorhanden</Text>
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
        
        <TouchableOpacity style={styles.bottomNavItem} onPress={() => navigateToTab('database')}>
          <Ionicons name="search" size={24} color={colors.textMuted} />
          <Text style={styles.bottomNavText}>Datenbank</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.bottomNavItem}>
          <Ionicons name="document-text" size={24} color={colors.primary} />
          <Text style={[styles.bottomNavText, styles.bottomNavTextActive]}>Berichte</Text>
        </TouchableOpacity>
      </View>

      {/* Create/Edit Report Modal */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {editingReport ? 'Bericht bearbeiten' : 'Neuen Bericht erstellen'}
              </Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Titel *</Text>
                <TextInput
                  style={styles.input}
                  value={reportForm.title}
                  onChangeText={(text) => setReportForm(prev => ({ ...prev, title: text }))}
                  placeholder="Schichtbericht vom..."
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Schichtdatum</Text>
                <TextInput
                  style={styles.input}
                  value={reportForm.shift_date}
                  onChangeText={(text) => setReportForm(prev => ({ ...prev, shift_date: text }))}
                  placeholder="YYYY-MM-DD"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Berichtinhalt *</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={reportForm.content}
                  onChangeText={(text) => setReportForm(prev => ({ ...prev, content: text }))}
                  placeholder="Detaillierter Bericht über die Schicht, Vorfälle, besondere Vorkommnisse..."
                  multiline
                />
              </View>

              <TouchableOpacity style={styles.modalButton} onPress={createOrUpdateReport}>
                <Text style={styles.modalButtonText}>
                  {editingReport ? 'Bericht aktualisieren' : 'Bericht erstellen'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.modalCloseButton} 
                onPress={() => {
                  setShowCreateModal(false);
                  setEditingReport(null);
                  setReportForm({
                    title: '',
                    content: '',
                    shift_date: new Date().toISOString().split('T')[0],
                  });
                }}
              >
                <Text style={[styles.modalButtonText, { color: colors.surface }]}>Abbrechen</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Report Detail Modal */}
      <Modal visible={showDetailModal} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: 'center' }}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Bericht Details</Text>
              
              {selectedReport && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Titel</Text>
                    <Text style={styles.input}>{selectedReport.title}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Schichtdatum</Text>
                    <Text style={styles.input}>{selectedReport.shift_date}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Autor</Text>
                    <Text style={styles.input}>{selectedReport.author_name}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Status</Text>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(selectedReport.status) }]}>
                      <Text style={styles.statusText}>{getStatusText(selectedReport.status)}</Text>
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Inhalt</Text>
                    <ScrollView style={[styles.input, { height: 200 }]} nestedScrollEnabled>
                      <Text style={{ color: colors.text }}>{selectedReport.content}</Text>
                    </ScrollView>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Erstellt am</Text>
                    <Text style={styles.input}>
                      {new Date(selectedReport.created_at).toLocaleString('de-DE')}
                    </Text>
                  </View>

                  {(selectedReport.author_id === user?.id || user?.role === 'admin') && (
                    <View style={styles.actionButtonsContainer}>
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.editButton]} 
                        onPress={() => {
                          setShowDetailModal(false);
                          editReport(selectedReport);
                        }}
                      >
                        <Text style={styles.modalButtonText}>Bearbeiten</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={[styles.actionButton, styles.deleteButton]} 
                        onPress={() => deleteReport(selectedReport.id)}
                      >
                        <Text style={styles.modalButtonText}>Löschen</Text>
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