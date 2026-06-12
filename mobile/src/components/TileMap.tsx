import React, { useState } from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';

const TILE_SIZE = 256;

function tileOf(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const tx = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    tileX: Math.floor(tx),
    tileY: Math.floor(ty),
    fracX: tx - Math.floor(tx),
    fracY: ty - Math.floor(ty),
  };
}

interface Props {
  latitude: number;
  longitude: number;
  height?: number;
  zoom?: number;
}

export function TileMap({ latitude, longitude, height = 150, zoom = 15 }: Props) {
  const [w, setW] = useState(0);

  if (w === 0) {
    return (
      <View
        style={[styles.bg, { height }]}
        onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      />
    );
  }

  const { tileX, tileY, fracX, fracY } = tileOf(latitude, longitude, zoom);

  const tiles = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const left = Math.round((dx - fracX) * TILE_SIZE + w / 2);
      const top  = Math.round((dy - fracY) * TILE_SIZE + height / 2);
      const sub = ['a', 'b', 'c'][(Math.abs(tileX + dx + tileY + dy)) % 3];
      const url  = `https://${sub}.tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`;
      tiles.push({ key: `${dx},${dy}`, url, left, top });
    }
  }

  return (
    <View
      style={[styles.bg, { height, overflow: 'hidden' }]}
      onLayout={(e) => {
        const nw = Math.round(e.nativeEvent.layout.width);
        if (nw !== w) setW(nw);
      }}
    >
      {tiles.map((t) => (
        <Image
          key={t.key}
          source={{ uri: t.url }}
          style={[styles.tile, { left: t.left, top: t.top }]}
          fadeDuration={0}
        />
      ))}
      <View style={StyleSheet.absoluteFill}>
        <View style={[styles.pin, { top: height / 2 - 22, left: w / 2 - 10 }]}>
          <Text style={styles.pinEmoji}>📍</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg:   { backgroundColor: '#cdd5cc' },
  tile: { position: 'absolute', width: TILE_SIZE, height: TILE_SIZE },
  pin:  { position: 'absolute' },
  pinEmoji: { fontSize: 22, lineHeight: 24 },
});
