import { Card, Text } from 'tamagui'

type WalletUiStatusAlertProps = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function WalletUiStatusAlert({ description, status, title }: WalletUiStatusAlertProps) {
  const danger = status === 'danger'

  return (
    <Card
      backgroundColor={danger ? 'red-200' : 'green-200'}
      borderColor={danger ? 'red-700' : 'green-700'}
      borderWidth={1}
      gap={4}
      p={12}
    >
      <Text color={danger ? 'red-900' : 'green-900'} fontWeight="600">
        {title}
      </Text>
      <Text color={danger ? 'red-900' : 'green-900'} fontSize={12}>
        {description}
      </Text>
    </Card>
  )
}
