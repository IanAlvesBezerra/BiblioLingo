import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/src/theme/palette';

export default function NotFoundScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;

  return (
    <>
      <Stack.Screen options={{ title: 'Página não encontrada' }} />
      <View style={[styles.container, { backgroundColor: palette.bg }]}>
        <Text
          style={[
            styles.title,
            { color: palette.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          Esta tela não foi encontrada.
        </Text>

        <Link href="/" style={styles.link}>
          <Text
            style={[
              styles.linkText,
              { color: palette.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Voltar para o início
          </Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 15,
  },
});
