// Presets shared by VideoDubber v0.28.1 and the pinned VieNeu SDK 3.0.5.
export const dubVoices = {
  'vieneu-v3-ngoc-lan': 'Ngọc Lan',
  'vieneu-v3-ngoc-linh': 'Ngọc Linh',
  'vieneu-v3-truc-ly': 'Trúc Ly',
  'vieneu-v3-my-duyen': 'Mỹ Duyên',
  'vieneu-v3-xuan-vinh': 'Xuân Vĩnh',
  'vieneu-v3-thai-son': 'Thái Sơn',
  'vieneu-v3-gia-bao': 'Gia Bảo',
  'vieneu-v3-duc-tri': 'Đức Trí',
  'vieneu-v3-trong-huu': 'Trọng Hữu',
  'vieneu-v3-binh-an': 'Bình An',
} as const;

export type DubVoice = keyof typeof dubVoices;
export const defaultDubVoice: DubVoice = 'vieneu-v3-ngoc-lan';
