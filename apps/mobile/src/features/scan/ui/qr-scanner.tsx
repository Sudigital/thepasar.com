import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useState } from 'react'
import { Modal } from 'react-native'
import { Button, Text, YStack } from 'tamagui'

import { mintFromQr } from '@/features/scan/data-access/qr-payload'

export function QrScanner({
  onClose,
  onMint,
  visible,
}: {
  onClose(): void
  onMint(mint: string): void
  visible: boolean
}) {
  const [permission, requestPermission] = useCameraPermissions()
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (visible && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission()
    }
  }, [permission, requestPermission, visible])

  return (
    <Modal animationType="slide" onRequestClose={onClose} onShow={() => setHint(null)} visible={visible}>
      <YStack backgroundColor="background" flex={1}>
        {permission?.granted ? (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={
              hint
                ? undefined
                : ({ data }) => {
                    const mint = mintFromQr(data)
                    if (!mint) {
                      setHint('That QR code does not hold a Solana mint or a Solana Pay transfer request.')
                      return
                    }
                    onMint(mint)
                  }
            }
            style={{ flex: 1 }}
          />
        ) : (
          <YStack flex={1} gap={12} items="center" justify="center" p={24}>
            <Text fontSize={14} fontWeight="600">
              Camera access is needed to scan a token QR.
            </Text>
            <Text color="color-10" fontSize={12} style={{ textAlign: 'center' }}>
              {permission?.canAskAgain === false
                ? 'Enable Camera in Android settings, then reopen this screen.'
                : 'Grant access, then point the camera at the QR.'}
            </Text>
            {permission?.canAskAgain === false ? null : (
              <Button onPress={() => void requestPermission()}>Allow camera</Button>
            )}
          </YStack>
        )}

        <YStack backgroundColor="background" borderColor="border-color" borderTopWidth={1} gap={8} p={16}>
          {hint ? (
            <Text accessibilityLiveRegion="polite" color="yellow-100" fontSize={12}>
              {hint}
            </Text>
          ) : (
            <Text color="color-10" fontSize={11}>
              Point the camera at a token QR code, or a Solana Pay request for that token.
            </Text>
          )}
          {hint ? (
            <Button
              onPress={() => {
                setHint(null)
              }}
            >
              Scan again
            </Button>
          ) : null}
          <Button onPress={onClose} variant="outlined">
            Cancel
          </Button>
        </YStack>
      </YStack>
    </Modal>
  )
}
