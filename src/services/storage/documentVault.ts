
import * as FileSystem from 'expo-file-system/legacy';

const VAULT_FOLDER = 'laporaja-vault/';

export interface StoredVaultFile {
  name: string;
  uri: string;
  size: number;
  modifiedAt: number;
}

function getVaultDirectory(): string {
  if (!FileSystem.documentDirectory) {
    throw new Error('Document directory tidak tersedia');
  }

  return `${FileSystem.documentDirectory}${VAULT_FOLDER}`;
}

// Membuat folder penyimpanan jika belum tersedia
export async function initializeVault(): Promise<string> {
  const directory = getVaultDirectory();
  const info = await FileSystem.getInfoAsync(directory);

  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directory, {
      intermediates: true,
    });
  }

  return directory;
}

// Menyimpan foto atau dokumen ke penyimpanan internal aplikasi
export async function saveVaultFile(
  sourceUri: string,
  fileName: string,
): Promise<string> {
  if (!sourceUri) {
    throw new Error('File sumber tidak ditemukan');
  }

  const directory = await initializeVault();

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destination = `${directory}${Date.now()}_${safeName}`;

  await FileSystem.copyAsync({
    from: sourceUri,
    to: destination,
  });

  return destination;
}

// Mengambil daftar seluruh file yang tersimpan
export async function getVaultFiles(): Promise<StoredVaultFile[]> {
  const directory = await initializeVault();
  const names = await FileSystem.readDirectoryAsync(directory);

  const results = await Promise.all(
    names.map(async (name): Promise<StoredVaultFile | null> => {
      const uri = `${directory}${name}`;
      const info = await FileSystem.getInfoAsync(uri);

      if (!info.exists || info.isDirectory) {
        return null;
      }

      return {
        name,
        uri,
        size: info.size ?? 0,
        modifiedAt: info.modificationTime ?? 0,
      };
    }),
  );

  return results.filter(
    (item): item is StoredVaultFile => item !== null,
  );
}

// Menghapus file dari Document Vault
export async function deleteVaultFile(uri: string): Promise<void> {
  const directory = await initializeVault();

  if (!uri.startsWith(directory)) {
    throw new Error('File berada di luar Document Vault');
  }

  await FileSystem.deleteAsync(uri, {
    idempotent: true,
  });
}
