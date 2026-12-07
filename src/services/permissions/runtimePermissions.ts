
import * as Location from 'expo-location';
import {
  createAuditEvent,
  recordAuditEvent,
} from '../audit/activityAudit';

export async function requestLocationPermission(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();

  const result = current.granted
    ? current
    : await Location.requestForegroundPermissionsAsync();

  recordAuditEvent(
    createAuditEvent(
      result.granted
        ? 'LOCATION_PERMISSION_GRANTED'
        : 'LOCATION_PERMISSION_DENIED',
    ),
  );

  return result.granted;
}

export async function getCurrentGPSLocation() {
  const permitted = await requestLocationPermission();

  if (!permitted) {
    throw new Error('Izin lokasi belum diberikan');
  }

  return Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
}
