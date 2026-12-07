
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryPicker } from '../components/form/CategoryPicker';
import { FormInput } from '../components/form/FormInput';
import { WatermarkPreview } from '../components/vault/WatermarkPreview';
import { saveVaultFile } from '../services/storage/documentVault';
import {
  getCurrentGPSLocation,
} from '../services/permissions/runtimePermissions';
import { colors, radius, shadows, spacing, touchTarget, typography } from '../theme';
import { ReportCategory } from '../types/ui';
import { PhotoWatermark, ReportDraft } from '../types/vault';

export interface CreateReportModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmitReport: (draft: ReportDraft) => void;
}

interface GPSData {
  latitude: number;
  longitude: number;
  locationLabel?: string;
}

export const CreateReportModal: React.FC<CreateReportModalProps> = ({
  visible,
  onClose,
  onSubmitReport,
}) => {
  const insets = useSafeAreaInsets();

  const cameraRef = useRef<CameraView | null>(null);
  const [cameraPermission, requestCameraPermission] =
    useCameraPermissions();

  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<ReportCategory>('infrastructure');
  const [description, setDescription] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [watermark, setWatermark] =
    useState<PhotoWatermark | null>(null);
  const [titleError, setTitleError] = useState('');

  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [pendingGPS, setPendingGPS] = useState<GPSData | null>(null);

  /**
   * Meminta izin kamera dan GPS saat fitur digunakan.
   */
  const handleOpenCamera = async () => {
    try {
      if (!cameraPermission?.granted) {
        const permission = await requestCameraPermission();

        if (!permission.granted) {
          Alert.alert(
            'Izin Kamera Ditolak',
            'Aktifkan izin kamera melalui pengaturan aplikasi untuk mengambil foto.',
          );
          return;
        }
      }

      const location = await getCurrentGPSLocation();

      let locationLabel = 'Lokasi GPS terdeteksi';

      try {
        const addresses = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });

        const address = addresses[0];

        if (address) {
          locationLabel = [
            address.district,
            address.city ?? address.subregion,
          ]
            .filter(Boolean)
            .join(', ') || locationLabel;
        }
      } catch {
        // GPS tetap dapat digunakan meskipun reverse geocoding gagal.
      }

      setPendingGPS({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        locationLabel,
      });

      setCameraOpen(true);
    } catch (error) {
      Alert.alert(
        'Lokasi Tidak Tersedia',
        error instanceof Error
          ? error.message
          : 'Gagal mendapatkan lokasi GPS.',
      );
    }
  };

  /**
   * Mengambil foto asli dari kamera perangkat.
   */
  const handleCapturePhoto = async () => {
    if (!cameraRef.current || !pendingGPS) {
      return;
    }

    try {
      setCapturing(true);

      const capturedPhoto =
        await cameraRef.current.takePictureAsync({
          quality: 0.85,
          skipProcessing: false,
        });

      if (!capturedPhoto?.uri) {
        throw new Error('Foto gagal diambil');
      }

      const savedUri = await saveVaultFile(
        capturedPhoto.uri,
        `report-${Date.now()}.jpg`,
      );

      const currentTime = new Date();

      const photoWatermark: PhotoWatermark = {
        latitude: pendingGPS.latitude,
        longitude: pendingGPS.longitude,
        timestampFormatted:
          currentTime.toLocaleString('id-ID', {
            timeZone: 'Asia/Jakarta',
          }) + ' WIB',
        locationLabel: pendingGPS.locationLabel,
      };

      setPhotoUri(savedUri);
      setWatermark(photoWatermark);
      setCameraOpen(false);
    } catch (error) {
      Alert.alert(
        'Gagal Mengambil Foto',
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat menyimpan foto.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUri(null);
    setWatermark(null);
  };

  const handleSubmit = () => {
    if (!title.trim()) {
      setTitleError('Judul laporan tidak boleh kosong');
      return;
    }

    setTitleError('');

    onSubmitReport({
      title: title.trim(),
      category,
      urgency: 'high',
      description,
      photoUri,
      watermark,
    });

    setTitle('');
    setDescription('');
    setPhotoUri(null);
    setWatermark(null);
    setCategory('infrastructure');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.root,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            Buat Laporan Baru
          </Text>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Tutup formulir laporan"
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}
        >
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <FormInput
              label="Judul Laporan / Kejadian *"
              placeholder="Contoh: Jalan Ambles di Simpang Lima"
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                if (titleError) setTitleError('');
              }}
              error={titleError}
            />

            <CategoryPicker
              selectedCategory={category}
              onSelectCategory={setCategory}
            />

            <FormInput
              label="Deskripsi Kejadian"
              placeholder="Jelaskan kondisi di lokasi dan dampaknya..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />

            <WatermarkPreview
              photoUri={photoUri}
              watermark={watermark}
              onCapturePress={handleOpenCamera}
              onRemovePhoto={handleRemovePhoto}
            />

            <Pressable
              onPress={handleSubmit}
              accessibilityRole="button"
              accessibilityLabel="Kirim laporan warga"
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
              ]}
            >
              <Text style={styles.submitText}>
                Simpan & Terbitkan Laporan
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Kamera perangkat */}
        {cameraOpen && (
          <View style={styles.cameraScreen}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
            />

            <View style={styles.cameraHeader}>
              <Text style={styles.cameraTitle}>
                Ambil Foto Bukti
              </Text>

              <Pressable
                onPress={() => setCameraOpen(false)}
                style={styles.cameraClose}
              >
                <Text style={styles.cameraCloseText}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.cameraFooter}>
              <Text style={styles.gpsInfo}>
                GPS: {pendingGPS?.latitude.toFixed(6)},{' '}
                {pendingGPS?.longitude.toFixed(6)}
              </Text>

              <Pressable
                onPress={handleCapturePhoto}
                disabled={capturing}
                style={styles.captureButton}
              >
                {capturing ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <View style={styles.captureInner} />
                )}
              </Pressable>

              <Text style={styles.captureHint}>
                Tekan untuk mengambil foto
              </Text>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    ...shadows.neuFlat,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitle: {
    ...typography.sectionTitle,
    color: colors.primaryDark,
  },
  closeButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: colors.primary,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.xxl,
    elevation: 3,
  },
  submitButtonPressed: {
    backgroundColor: colors.primaryDark,
    opacity: 0.9,
  },
  submitText: {
    ...typography.sectionTitle,
    color: colors.textInverse,
  },
  cameraScreen: {
...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
    zIndex: 20,
  },
  camera: {
    flex: 1,
  },
  cameraHeader: {
    position: 'absolute',
    top: 16,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cameraTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  cameraClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraCloseText: {
    color: '#FFFFFF',
    fontSize: 22,
  },
  cameraFooter: {
    position: 'absolute',
    bottom: 35,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  gpsInfo: {
    color: '#FFFFFF',
    fontSize: 12,
    marginBottom: 18,
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 8,
    borderRadius: 8,
  },
  captureButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
  },
  captureHint: {
    color: '#FFFFFF',
    marginTop: 12,
    fontSize: 12,
  },
});
