import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';

export type AppIconName =
  | 'flame'
  | 'book'
  | 'freeze'
  | 'xp'
  | 'trophy'
  | 'check_badge'
  | 'sparkles'
  | 'lock'
  | 'bell'
  | 'sound'
  | 'catalog'
  | 'olive'
  | 'cross'
  | 'sun'
  | 'moon'
  | 'morning'
  | 'lunch';

interface AppIconProps {
  name: AppIconName;
  size?: number;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Biblioteca própria de ícones vetoriais do BiblioLingo no estilo editorial
 * plano em camadas ("Terra, Linho e Luz"), alinhada ao ícone principal do app.
 */
export function AppIcon({ name, size = 20, opacity = 1, style }: AppIconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="1.5 1.5 29 29"
      style={[opacity < 1 ? { opacity } : undefined, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {renderIconArtwork(name)}
    </Svg>
  );
}

function renderIconArtwork(name: AppIconName) {
  switch (name) {
    case 'flame':
      return (
        <>
          <Path
            d="M15.4 3.2C16.3 7.3 24.3 12.1 24.3 19.8C24.3 24.9 20.6 28.6 16 28.6C11.4 28.6 7.7 24.9 7.7 19.8C7.7 14.3 12.4 9.9 14.4 5.9C14.8 5.0 15.1 4.1 15.4 3.2Z"
            fill="#DF5A2B"
          />
          <Path
            d="M16.1 12.4C17.1 15.2 20.5 17.8 20.5 21.7C20.5 24.7 18.5 26.8 16 26.8C13.5 26.8 11.5 24.7 11.5 21.7C11.5 18.6 14.5 16.0 15.6 13.7C15.8 13.2 16.0 12.8 16.1 12.4Z"
            fill="#F6BC47"
          />
        </>
      );

    case 'book':
      return (
        <>
          <Path
            d="M3.5 9.2C3.5 8.1 4.4 7.2 5.5 7.2H26.5C27.6 7.2 28.5 8.1 28.5 9.2V22.8C28.5 23.9 27.6 24.8 26.5 24.8H19.4C18.3 26.1 17.2 26.8 16 26.8C14.8 26.8 13.7 26.1 12.6 24.8H5.5C4.4 24.8 3.5 23.9 3.5 22.8V9.2Z"
            fill="#6E4730"
          />
          <Path
            d="M5.4 8.2C9.2 7.8 12.7 8.8 15.1 10.6V23.2C12.7 21.7 9.2 21.2 5.4 21.9V8.2Z"
            fill="#E3D4BE"
          />
          <Path
            d="M26.6 8.2C22.8 7.8 19.3 8.8 16.9 10.6V23.2C19.3 21.7 22.8 21.2 26.6 21.9V8.2Z"
            fill="#E3D4BE"
          />
          <Path
            d="M7.0 6.5C10.4 6.2 13.3 7.2 15.2 9.0V21.7C13.2 20.1 10.3 19.5 7.0 20.2V6.5Z"
            fill="#FBF6EC"
          />
          <Path
            d="M25.0 6.5C21.6 6.2 18.7 7.2 16.8 9.0V21.7C18.8 20.1 21.7 19.5 25.0 20.2V6.5Z"
            fill="#FBF6EC"
          />
          <Path
            d="M19.4 23.4H22.8V29.3L21.1 27.9L19.4 29.3V23.4Z"
            fill="#D9A03B"
          />
        </>
      );

    case 'freeze':
      return (
        <>
          <G
            stroke="#4EA8CC"
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <Path d="M16 4.2V27.8M12.6 7.4L16 10.4L19.4 7.4M12.6 24.6L16 21.6L19.4 24.6" />
            <G rotation={60} origin="16, 16">
              <Path
                d="M16 4.2V27.8M12.6 7.4L16 10.4L19.4 7.4M12.6 24.6L16 21.6L19.4 24.6"
                stroke="#3B89AB"
              />
            </G>
            <G rotation={120} origin="16, 16">
              <Path d="M16 4.2V27.8M12.6 7.4L16 10.4L19.4 7.4M12.6 24.6L16 21.6L19.4 24.6" />
            </G>
          </G>
          <Polygon
            points="16,10.6 20.7,13.3 20.7,18.7 16,21.4 11.3,18.7 11.3,13.3"
            fill="#3B89AB"
          />
          <Polygon
            points="16,12.2 19.3,14.1 19.3,17.9 16,19.8 12.7,17.9 12.7,14.1"
            fill="#A6E0F4"
          />
          <Circle cx={16} cy={16} r={1.7} fill="#EFFBFF" />
        </>
      );

    case 'xp':
      return (
        <>
          <Path
            d="M18.3 3.4L7.4 16.6C6.8 17.3 7.3 18.4 8.3 18.4H14.5L12.6 27.6C12.4 28.6 13.7 29.2 14.3 28.4L24.8 14.9C25.4 14.2 24.9 13.1 23.9 13.1H17.8L20.0 4.3C20.2 3.3 18.9 2.7 18.3 3.4Z"
            fill="#E39B20"
          />
          <Path
            d="M17.2 7.5L10.8 15.7H15.8L14.8 22.8L21.3 15.1H16.2L17.2 7.5Z"
            fill="#FCE088"
          />
        </>
      );

    case 'trophy':
      return (
        <>
          <Path
            d="M9.5 8.5H6.8C5.4 8.5 4.4 9.7 4.6 11.1C5.1 14.2 7.1 16.4 10.2 16.8"
            fill="none"
            stroke="#C48622"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M22.5 8.5H25.2C26.6 8.5 27.6 9.7 27.4 11.1C26.9 14.2 24.9 16.4 21.8 16.8"
            fill="none"
            stroke="#C48622"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M9.2 6.0C9.2 5.2 9.9 4.5 10.7 4.5H21.3C22.1 4.5 22.8 5.2 22.8 6.0V13.4C22.8 17.5 19.8 20.6 16 20.6C12.2 20.6 9.2 17.5 9.2 13.4V6.0Z"
            fill="#E2A32F"
          />
          <Path
            d="M12.2 7.2H14.6V14.2C14.6 15.6 15.1 16.8 15.8 17.7C13.6 17.2 12.2 15.4 12.2 13.2V7.2Z"
            fill="#F9DF8B"
          />
          <Rect x={14.2} y={19.8} width={3.6} height={4.8} rx={1} fill="#C48622" />
          <Rect x={10.2} y={24.0} width={11.6} height={3.6} rx={1.8} fill="#7A4F30" />
        </>
      );

    case 'check_badge':
      return (
        <>
          <Circle cx={16} cy={16} r={12.5} fill="#4E8354" />
          <Path
            d="M27.6 11.5C28.2 12.9 28.5 14.4 28.5 16C28.5 22.9 22.9 28.5 16 28.5C11.6 28.5 7.7 26.2 5.5 22.7C8.2 24.6 11.7 25.5 15.5 25.1C22.0 24.4 26.8 18.8 27.6 11.5Z"
            fill="#3B6841"
          />
          <Path
            d="M10.5 16.3L14.2 20.0L21.8 12.1"
            fill="none"
            stroke="#FBF8F2"
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );

    case 'sparkles':
      return (
        <>
          <Path
            d="M13.2 4.5C13.8 10.6 16.4 13.2 22.5 13.8C16.4 14.4 13.8 17.0 13.2 23.1C12.6 17.0 10.0 14.4 3.9 13.8C10.0 13.2 12.6 10.6 13.2 4.5Z"
            fill="#E3A330"
          />
          <Path
            d="M13.2 9.4C13.5 12.1 14.7 13.3 17.4 13.8C14.7 14.3 13.5 15.5 13.2 18.2C12.9 15.5 11.7 14.3 9.0 13.8C11.7 13.3 12.9 12.1 13.2 9.4Z"
            fill="#FCE59B"
          />
          <Path
            d="M23.5 17.5C23.9 20.4 25.1 21.6 28.0 22.0C25.1 22.4 23.9 23.6 23.5 26.5C23.1 23.6 21.9 22.4 19.0 22.0C21.9 21.6 23.1 20.4 23.5 17.5Z"
            fill="#D48E28"
          />
          <Path
            d="M23.8 5.2C24.0 7.0 24.8 7.8 26.6 8.0C24.8 8.2 24.0 9.0 23.8 10.8C23.6 9.0 22.8 8.2 21.0 8.0C22.8 7.8 23.6 7.0 23.8 5.2Z"
            fill="#F3CA6B"
          />
        </>
      );

    case 'lock':
      return (
        <>
          <Path
            d="M11.2 14.2V10.8C11.2 8.1 13.3 6.0 16 6.0C18.7 6.0 20.8 8.1 20.8 10.8V14.2"
            fill="none"
            stroke="#968574"
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          <Rect x={6.5} y={13.5} width={19} height={13.8} rx={4.2} fill="#736050" />
          <Path
            d="M10.7 13.5H21.3C23.6 13.5 25.5 15.4 25.5 17.7V18.2H6.5V17.7C6.5 15.4 8.4 13.5 10.7 13.5Z"
            fill="#8A7665"
          />
          <Circle cx={16} cy={19.5} r={2.1} fill="#F7F2E8" />
          <Rect x={14.9} y={20.4} width={2.2} height={3.6} rx={1.1} fill="#F7F2E8" />
        </>
      );

    case 'bell':
      return (
        <>
          <Circle cx={16} cy={5.8} r={2.1} fill="#B87E20" />
          <Path
            d="M16 6.8C11.5 6.8 8.6 10.1 8.6 14.7V19.0L6.3 21.7C5.8 22.3 6.2 23.3 7.0 23.3H25.0C25.8 23.3 26.2 22.3 25.7 21.7L23.4 19.0V14.7C23.4 10.1 20.5 6.8 16 6.8Z"
            fill="#E0A132"
          />
          <Path
            d="M12.2 10.6C11.1 11.7 10.6 13.3 10.6 15.1V18.4H13.0V14.9C13.0 13.2 13.4 11.8 14.3 10.7C13.5 10.5 12.8 10.5 12.2 10.6Z"
            fill="#F8DC8B"
          />
          <Path
            d="M12.8 24.4C13.2 26.3 14.5 27.6 16 27.6C17.5 27.6 18.8 26.3 19.2 24.4H12.8Z"
            fill="#9E6919"
          />
        </>
      );

    case 'sound':
      return (
        <>
          <Path
            d="M5.5 12.6C5.5 11.5 6.4 10.6 7.5 10.6H11.0L16.8 6.4C17.8 5.7 19.2 6.4 19.2 7.6V24.4C19.2 25.6 17.8 26.3 16.8 25.6L11.0 21.4H7.5C6.4 21.4 5.5 20.5 5.5 19.4V12.6Z"
            fill="#6E4730"
          />
          <Rect x={7.5} y={12.6} width={3.0} height={6.8} rx={1.2} fill="#C89B54" />
          <Path
            d="M22.4 12.2C23.9 13.5 24.6 14.8 24.6 16.0C24.6 17.2 23.9 18.5 22.4 19.8"
            fill="none"
            stroke="#D99A34"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M25.2 9.2C27.5 11.2 28.6 13.5 28.6 16.0C28.6 18.5 27.5 20.8 25.2 22.8"
            fill="none"
            stroke="#EBC26B"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        </>
      );

    case 'catalog':
      return (
        <>
          <Path d="M16 4.2L27.2 9.6L16 15.0L4.8 9.6L16 4.2Z" fill="#E0A16A" />
          <Path d="M4.8 9.6L16 15.0V27.6L4.8 22.2V9.6Z" fill="#C27A44" />
          <Path d="M27.2 9.6L16 15.0V27.6L27.2 22.2V9.6Z" fill="#995A2F" />
          <Path
            d="M10.4 6.9L21.6 12.3V17.4L18.4 18.9V13.8L7.2 8.4L10.4 6.9Z"
            fill="#6E4730"
          />
          <Circle cx={20.0} cy={17.8} r={2.2} fill="#F2C25B" />
        </>
      );

    case 'olive':
      return (
        <>
          <Path
            d="M7.5 26.2C11.2 21.5 16.4 15.6 24.2 7.8"
            fill="none"
            stroke="#755336"
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <Path
            d="M12.2 19.6C7.6 18.4 6.2 14.3 9.2 11.5C12.8 11.8 14.4 15.4 12.2 19.6Z"
            fill="#5B7A4B"
          />
          <Path
            d="M17.2 14.4C13.3 12.8 12.6 8.8 15.8 6.4C19.0 7.2 19.8 10.8 17.2 14.4Z"
            fill="#7C9C67"
          />
          <Path
            d="M14.2 20.2C18.4 18.2 22.3 19.6 22.8 23.4C19.2 25.0 15.6 23.8 14.2 20.2Z"
            fill="#7C9C67"
          />
          <Path
            d="M19.0 14.8C23.0 13.0 26.4 14.4 26.6 18.0C23.2 19.4 20.0 18.2 19.0 14.8Z"
            fill="#5B7A4B"
          />
          <Path
            d="M22.2 9.4C22.4 5.8 25.6 4.4 27.6 5.6C27.2 8.6 25.0 10.2 22.2 9.4Z"
            fill="#7C9C67"
          />
          <Circle cx={13.0} cy={23.5} r={2.1} fill="#DFA742" />
          <Circle cx={19.6} cy={11.2} r={1.8} fill="#DFA742" />
        </>
      );

    case 'cross':
      return (
        <>
          <Rect x={13.2} y={3.8} width={5.6} height={24.4} rx={2.0} fill="#C99133" />
          <Rect x={7.0} y={9.6} width={18.0} height={5.4} rx={2.0} fill="#C99133" />
          <Rect x={14.7} y={5.4} width={1.8} height={21.0} rx={0.9} fill="#F6DA8E" />
          <Rect x={8.6} y={11.1} width={14.6} height={1.8} rx={0.9} fill="#F6DA8E" />
        </>
      );

    case 'sun':
      return (
        <>
          <Circle cx={16} cy={16} r={6.8} fill="#E69B24" />
          <Circle cx={16} cy={16} r={4.0} fill="#FCE083" />
          <G stroke="#E69B24" strokeWidth={2.6} strokeLinecap="round">
            <Line x1={16} y1={3.8} x2={16} y2={6.2} />
            <Line x1={16} y1={25.8} x2={16} y2={28.2} />
            <Line x1={3.8} y1={16} x2={6.2} y2={16} />
            <Line x1={25.8} y1={16} x2={28.2} y2={16} />
            <Line x1={7.4} y1={7.4} x2={9.1} y2={9.1} />
            <Line x1={22.9} y1={22.9} x2={24.6} y2={24.6} />
            <Line x1={24.6} y1={7.4} x2={22.9} y2={9.1} />
            <Line x1={9.1} y1={22.9} x2={7.4} y2={24.6} />
          </G>
        </>
      );

    case 'moon':
      return (
        <>
          <Path
            d="M21.8 19.6C16.2 19.6 11.8 15.2 11.8 9.6C11.8 7.7 12.3 5.9 13.3 4.4C8.4 5.5 4.8 9.9 4.8 15.2C4.8 21.4 9.8 26.4 16.0 26.4C20.9 26.4 25.1 23.2 26.5 18.8C25.1 19.3 23.5 19.6 21.8 19.6Z"
            fill="#5A74A8"
          />
          <Path
            d="M9.6 10.6C8.5 12.1 8.0 13.9 8.0 15.8C8.0 19.7 10.8 22.9 14.5 23.6C11.7 22.2 10.0 19.2 10.0 15.8C10.0 13.9 10.4 12.1 11.2 10.6C10.6 10.5 10.1 10.5 9.6 10.6Z"
            fill="#8EA7D6"
          />
          <Path
            d="M23.0 6.2C23.3 8.4 24.3 9.4 26.5 9.7C24.3 10.0 23.3 11.0 23.0 13.2C22.7 11.0 21.7 10.0 19.5 9.7C21.7 9.4 22.7 8.4 23.0 6.2Z"
            fill="#EBB94B"
          />
        </>
      );

    case 'morning':
      return (
        <>
          <Path
            d="M22.2 14.8H24.6C26.2 14.8 27.4 16.0 27.4 17.6C27.4 19.2 26.2 20.4 24.6 20.4H22.0"
            fill="none"
            stroke="#B85F39"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M6.8 13.2C6.8 12.4 7.5 11.8 8.3 11.8H21.3C22.1 11.8 22.8 12.4 22.8 13.2V18.6C22.8 22.4 19.8 25.0 14.8 25.0C9.8 25.0 6.8 22.4 6.8 18.6V13.2Z"
            fill="#C96D44"
          />
          <Ellipse cx={14.8} cy={12.8} rx={6.6} ry={1.8} fill="#4E2F1E" />
          <Rect x={6.0} y={25.2} width={17.6} height={2.4} rx={1.2} fill="#D8C7B2" />
          <Path
            d="M11.8 9.2C11.2 7.8 12.4 6.8 11.8 5.2"
            fill="none"
            stroke="#DBA851"
            strokeWidth={2.0}
            strokeLinecap="round"
          />
          <Path
            d="M16.8 9.2C16.2 7.8 17.4 6.8 16.8 5.2"
            fill="none"
            stroke="#DBA851"
            strokeWidth={2.0}
            strokeLinecap="round"
          />
        </>
      );

    case 'lunch':
      return (
        <>
          <Circle cx={16} cy={16.5} r={8.2} fill="#D6C6B0" />
          <Circle cx={16} cy={16.5} r={5.6} fill="#FBF8F2" />
          <Circle cx={16} cy={16.5} r={3.4} fill="#EDE4D5" />
          <Path
            d="M4.8 8.8V13.8C4.8 14.9 5.5 15.6 6.2 15.6V24.2"
            fill="none"
            stroke="#756455"
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Line
            x1={7.5}
            y1={8.8}
            x2={7.5}
            y2={14.2}
            stroke="#756455"
            strokeWidth={2.0}
            strokeLinecap="round"
          />
          <Path
            d="M26.6 24.2V9.0C25.1 9.6 24.4 11.6 24.4 14.6V16.8H26.6"
            fill="none"
            stroke="#756455"
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
  }
}
