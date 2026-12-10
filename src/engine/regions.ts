/** Palm-side hand and forearm regions, drawn in a 40 20 160 300 viewBox (right hand). */
export const REGIONS = [
  { id: 'thumb', label: 'Thumb', d: 'M148 204 V162 Q162 140 175 113 A10 10 0 0 1 193 121 Q186 152 170 188 Q162 204 148 206 Z' },
  { id: 'index', label: 'Index finger', d: 'M126 127 V60 a10 10 0 0 1 20 0 V127 Z' },
  { id: 'middle', label: 'Middle finger', d: 'M102 127 V46 a10 10 0 0 1 20 0 V127 Z' },
  { id: 'ring', label: 'Ring finger', d: 'M78 127 V56 a10 10 0 0 1 20 0 V127 Z' },
  { id: 'little', label: 'Little finger', d: 'M56 127 V78 a9 9 0 0 1 18 0 V127 Z' },
  { id: 'palm', label: 'Palm', d: 'M60 131 H144 Q152 131 152 140 V186 Q150 214 122 216 H80 Q54 214 52 186 V140 Q52 131 60 131 Z' },
  { id: 'wrist', label: 'Wrist', d: 'M68 222 H136 Q140 222 140 226 V240 Q140 244 136 244 H68 Q64 244 64 240 V226 Q64 222 68 222 Z' },
  { id: 'forearm', label: 'Forearm', d: 'M66 250 H138 L146 316 H58 Z' },
] as const;
