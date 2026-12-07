// Simplified temple built in code, used only if a GLB cannot be loaded.
import { useEffect } from 'react'

const Box = ({ p, s, c }) => (
  <mesh position={p}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} roughness={0.9} />
  </mesh>
)

function Gate({ z, depth, tiers }) {
  return (
    <group position-z={z}>
      {[-4.4, 4.4].map((x) => <Box key={x} p={[x, 2.8, 0]} s={[4.6, 5.6, depth]} c="#c9a57a" />)}
      <Box p={[0, 6.25, 0]} s={[13.4, 1.3, depth]} c="#ddc29a" />
      {Array.from({ length: tiers }, (_, i) => (
        <group key={i} position-y={7.6 + i * 1.45}>
          <Box p={[0, 0, 0]} s={[12 * 0.9 ** i, 1.2, depth * 0.88 ** i]} c={i % 2 ? '#c9a57a' : '#ddc29a'} />
          <Box p={[0, 0.65, 0]} s={[12.4 * 0.9 ** i, 0.18, depth * 0.9 ** i + 0.2]} c="#681e2b" />
        </group>
      ))}
    </group>
  )
}

export function FallbackEntrance({ doors, onReady }) {
  useEffect(() => { onReady?.() }, [onReady])
  return (
    <group>
      <Box p={[0, -0.35, 8]} s={[150, 0.6, 120]} c="#b79672" />
      <Gate z={0} depth={6} tiers={7} />
      {[-1, 1].map((side, i) => (
        <group key={side} position={[side * 2, 0, 1.4]} ref={(g) => { if (g && doors) { doors.current ??= []; doors.current[i] = g } }}>
          <Box p={[-side * 0.99, 2.8, 0]} s={[1.98, 5.55, 0.16]} c="#4a241c" />
        </group>
      ))}
    </group>
  )
}

export function FallbackInterior({ onReady }) {
  useEffect(() => { onReady?.() }, [onReady])
  return (
    <group>
      {Array.from({ length: 9 }, (_, i) => [-2.7, 2.7].map((x) => (
        <Box key={`${i}${x}`} p={[x, 2.85, -4.4 - i * 3.45]} s={[0.6, 5.7, 0.6]} c="#c9a57a" />
      )))}
      <Box p={[0, 6.65, -18]} s={[12, 0.4, 30]} c="#ddc29a" />
      {[-5.35, 5.35].map((x) => <Box key={x} p={[x, 3.15, -18]} s={[0.7, 6.3, 30]} c="#c9a57a" />)}
      <Gate z={-34.5} depth={3} tiers={4} />
      <Box p={[0, 0.35, -52]} s={[8.4, 0.7, 7.4]} c="#f3e9d6" />
      {[-3.15, 3.15].map((x) => [-49.35, -54.65].map((z) => <Box key={`${x}${z}`} p={[x, 3.2, z]} s={[0.4, 5.1, 0.4]} c="#681e2b" />))}
      <Box p={[0, 6, -52]} s={[8, 0.6, 7]} c="#b58a48" />
      <Box p={[0, 6.8, -52]} s={[5.5, 1, 4.8]} c="#681e2b" />
    </group>
  )
}
