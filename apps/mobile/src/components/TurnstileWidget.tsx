import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useAppTheme } from '@/src/theme/palette';

const TURNSTILE_ORIGIN = 'https://bibliolingo.com.br';

export interface TurnstileWidgetProps {
  siteKey: string;
  resetKey?: number;
  onToken: (token: string | null) => void;
  onError?: (message: string) => void;
}

function buildTurnstileHtml(siteKey: string, theme: 'light' | 'dark'): string {
  const safeSiteKey = JSON.stringify(siteKey);
  const safeTheme = JSON.stringify(theme);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    #cf-widget {
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
    }
  </style>
  <script>
    function postMsg(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }
    var widgetId = null;
    window.onTurnstileLoad = function () {
      if (!window.turnstile) {
        postMsg({ type: 'error', code: 'script_missing' });
        return;
      }
      widgetId = window.turnstile.render('#cf-widget', {
        sitekey: ${safeSiteKey},
        theme: ${safeTheme},
        language: 'pt-BR',
        size: 'flexible',
        callback: function (token) {
          postMsg({ type: 'token', token: token });
        },
        'expired-callback': function () {
          postMsg({ type: 'expired' });
          if (widgetId !== null && window.turnstile) {
            window.turnstile.reset(widgetId);
          }
        },
        'error-callback': function (code) {
          postMsg({ type: 'error', code: String(code || 'unknown') });
        }
      });
    };
  </script>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad" async defer></script>
</head>
<body>
  <div id="cf-widget"></div>
</body>
</html>`;
}

function isAllowedTurnstileUrl(url: string): boolean {
  if (!url || url === 'about:blank') return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'bibliolingo.com.br' ||
      parsed.hostname === 'challenges.cloudflare.com'
    );
  } catch {
    return false;
  }
}

/**
 * Widget Cloudflare Turnstile embutido para React Native (via WebView isolada).
 * Usa a origem `https://bibliolingo.com.br`, compatível com o hostname
 * configurado no painel do Cloudflare Turnstile.
 */
export function TurnstileWidget({
  siteKey,
  resetKey = 0,
  onToken,
  onError,
}: TurnstileWidgetProps) {
  const theme = useAppTheme();
  const palette = theme.colors;
  const cfTheme: 'light' | 'dark' = theme.isDark ? 'dark' : 'light';

  const html = useMemo(() => buildTurnstileHtml(siteKey, cfTheme), [siteKey, cfTheme]);

  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          styles.webFallback,
          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
        ]}
      >
        <Text
          style={[
            styles.webFallbackText,
            { color: palette.textMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          Verificação Cloudflare Turnstile ativa no aplicativo mobile.
        </Text>
      </View>
    );
  }

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        token?: string;
        code?: string;
      };
      if (msg.type === 'token' && typeof msg.token === 'string' && msg.token.length > 0) {
        onToken(msg.token);
      } else if (msg.type === 'expired') {
        onToken(null);
      } else if (msg.type === 'error') {
        onToken(null);
        onError?.('Não foi possível carregar a verificação de segurança. Confira sua conexão.');
      }
    } catch {
      // Ignora mensagens fora do formato esperado
    }
  };

  return (
    <View style={styles.container}>
      <WebView
        key={`${siteKey}-${cfTheme}-${resetKey}`}
        source={{ html, baseUrl: TURNSTILE_ORIGIN }}
        originWhitelist={[TURNSTILE_ORIGIN, 'https://challenges.cloudflare.com', 'about:blank']}
        onShouldStartLoadWithRequest={(req) => isAllowedTurnstileUrl(req.url)}
        onMessage={handleMessage}
        onError={() => {
          onToken(null);
          onError?.('Sem conexão para carregar a verificação de segurança.');
        }}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        scrollEnabled={false}
        bounces={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 74,
    overflow: 'hidden',
    borderRadius: 10,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  webFallback: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
  },
  webFallbackText: {
    fontSize: 12,
    textAlign: 'center',
  },
});
