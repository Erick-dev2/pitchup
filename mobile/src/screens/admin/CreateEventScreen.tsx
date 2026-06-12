import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView,
  Platform, Modal, FlatList, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { COLORS, SPACING, FONT } from '../../utils/theme';
import { TileMap } from '../../components/TileMap';

// ─── Constantes ───────────────────────────────────────────────────────────────

const FORMATS = [
  { key: 'f5',  label: 'Fútbol 5',  desc: '10 jug. / mín. 8',  max: 10, min: 8,  defaultDuration: 60 },
  { key: 'f8',  label: 'Fútbol 8',  desc: '16 jug. / mín. 12', max: 16, min: 12, defaultDuration: 60 },
  { key: 'f11', label: 'Fútbol 11', desc: '22 jug. / mín. 20', max: 22, min: 20, defaultDuration: 90 },
];

const DURATION_OPTIONS = [
  { minutes: 60,  label: '60 min',              desc: '1 hora' },
  { minutes: 90,  label: '90 min',              desc: '1h 30 min' },
  { minutes: 120, label: '120 min + descanso',  desc: '2× 45 min' },
];

const SURFACE_OPTIONS = [
  { key: 'ARTIFICIAL_GRASS', label: 'Hierba artificial' },
  { key: 'GRASS',            label: 'Hierba natural' },
  { key: 'FUTSAL',           label: 'Fútbol sala / parqué' },
  { key: 'CONCRETE',         label: 'Hormigón' },
];

const DAY_NAMES   = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTH_NAMES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function buildDateOptions(): { label: string; value: string }[] {
  const options = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Empieza en mañana (i=1) y máximo 14 días vista
  for (let i = 1; i <= 14; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm   = String(d.getMonth() + 1).padStart(2, '0');
    const dd   = String(d.getDate()).padStart(2, '0');
    const label = i === 1
      ? `Mañana · ${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`
      : `${DAY_NAMES[d.getDay()]} · ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${yyyy}`;
    options.push({ label, value: `${yyyy}-${mm}-${dd}` });
  }
  return options;
}

function buildTimeOptions(): { label: string; value: string }[] {
  const options = [];
  for (let h = 7; h <= 23; h++) {
    for (const m of [0, 30]) {
      if (h === 23 && m === 30) continue;
      const hh = String(h).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      options.push({ label: `${hh}:${mm}`, value: `${hh}:${mm}` });
    }
  }
  return options;
}

const DATE_OPTIONS = buildDateOptions();
const TIME_OPTIONS = buildTimeOptions();

// ─── PickerModal genérico ─────────────────────────────────────────────────────

function PickerModal({
  visible, title, options, selected, onSelect, onClose,
}: {
  visible: boolean;
  title: string;
  options: { label: string; value: string }[];
  selected: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}) {
  const listRef = useRef<FlatList>(null);
  const selectedIndex = options.findIndex(o => o.value === selected);

  useEffect(() => {
    if (visible && selectedIndex >= 0) {
      setTimeout(() => {
        listRef.current?.scrollToIndex({ index: selectedIndex, animated: false, viewPosition: 0.3 });
      }, 100);
    }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={pm.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={pm.sheet}>
        <View style={pm.handle} />
        <View style={pm.sheetHeader}>
          <Text style={pm.sheetTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={pm.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.text} />
          </TouchableOpacity>
        </View>
        <FlatList
          ref={listRef}
          data={options}
          keyExtractor={i => i.value}
          getItemLayout={(_, index) => ({ length: 52, offset: 52 * index, index })}
          onScrollToIndexFailed={() => {}}
          contentContainerStyle={{ paddingBottom: 20 }}
          renderItem={({ item }) => {
            const isSelected = item.value === selected;
            return (
              <TouchableOpacity
                style={[pm.option, isSelected && pm.optionSelected]}
                onPress={() => { onSelect(item.value); onClose(); }}
              >
                <Text style={[pm.optionText, isSelected && pm.optionTextSelected]}>
                  {item.label}
                </Text>
                {isSelected && <Ionicons name="checkmark" size={18} color={COLORS.primary} />}
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </Modal>
  );
}

// ─── LocationSearchModal ──────────────────────────────────────────────────────

interface NominatimResult {
  place_id: string;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    road?: string;
    house_number?: string;
    city?: string;
    town?: string;
    village?: string;
    postcode?: string;
  };
}

function LocationSearchModal({
  visible, onConfirm, onClose,
}: {
  visible: boolean;
  onConfirm: (place: { name: string; address: string; lat: number; lng: number; surface: string }) => void;
  onClose: () => void;
}) {
  const [query, setQuery]           = useState('');
  const [results, setResults]       = useState<NominatimResult[]>([]);
  const [searching, setSearching]   = useState(false);
  const [selected, setSelected]     = useState<NominatimResult | null>(null);
  const [fieldName, setFieldName]   = useState('');
  const [surface, setSurface]       = useState('ARTIFICIAL_GRASS');
  const [saving, setSaving]         = useState(false);

  const search = useCallback(async () => {
    if (query.trim().length < 3) return;
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=6&countrycodes=es&addressdetails=1`;
      const res = await fetch(url, { headers: { 'User-Agent': 'PitchUpApp/1.0' } });
      const data: NominatimResult[] = await res.json();
      setResults(data);
    } catch {
      Alert.alert('Error', 'No se pudo conectar al buscador de ubicaciones');
    } finally {
      setSearching(false);
    }
  }, [query]);

  const handleConfirm = async () => {
    if (!selected) return;
    if (!fieldName.trim()) {
      Alert.alert('Error', 'Escribe un nombre para el campo');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/fields', {
        name: fieldName.trim(),
        address: selected.display_name,
        latitude: parseFloat(selected.lat),
        longitude: parseFloat(selected.lon),
        surfaceType: surface,
      });
      onConfirm({
        name: data.name,
        address: data.address,
        lat: parseFloat(selected.lat),
        lng: parseFloat(selected.lon),
        surface,
      });
      // Reset
      setQuery(''); setResults([]); setSelected(null); setFieldName('');
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo guardar el campo');
    } finally {
      setSaving(false);
    }
  };

  const shortAddress = (r: NominatimResult) => {
    const a = r.address;
    if (!a) return r.display_name.split(',').slice(0, 2).join(',');
    const parts = [a.road, a.house_number, a.city ?? a.town ?? a.village].filter(Boolean);
    return parts.join(', ') || r.display_name.split(',').slice(0, 2).join(',');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <TouchableOpacity style={pm.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[pm.sheet, { maxHeight: '92%' }]}>
        <View style={pm.handle} />
        <View style={pm.sheetHeader}>
          <Text style={pm.sheetTitle}>Buscar ubicación</Text>
          <TouchableOpacity onPress={onClose} style={pm.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: SPACING.md, paddingBottom: 48 }}>

          {/* Buscador */}
          <View style={loc.searchRow}>
            <View style={loc.searchBox}>
              <Ionicons name="search" size={16} color={COLORS.textMuted} />
              <TextInput
                style={loc.searchInput}
                placeholder="Escribe la calle, barrio o nombre del campo..."
                placeholderTextColor={COLORS.textMuted}
                value={query}
                onChangeText={setQuery}
                returnKeyType="search"
                onSubmitEditing={search}
                autoCorrect={false}
              />
              {query.length > 0 && (
                <TouchableOpacity onPress={() => { setQuery(''); setResults([]); setSelected(null); }}>
                  <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity style={loc.searchBtn} onPress={search} disabled={searching}>
              {searching
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={loc.searchBtnText}>Buscar</Text>
              }
            </TouchableOpacity>
          </View>

          {/* Resultados */}
          {results.length > 0 && !selected && (
            <View style={loc.resultsList}>
              {results.map(r => (
                <TouchableOpacity
                  key={r.place_id}
                  style={loc.resultRow}
                  onPress={() => { setSelected(r); setFieldName(''); }}
                >
                  <Ionicons name="location-outline" size={20} color={COLORS.primary} style={{ marginTop: 2 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={loc.resultName} numberOfLines={1}>{shortAddress(r)}</Text>
                    <Text style={loc.resultFull} numberOfLines={2}>{r.display_name}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Confirmación de ubicación seleccionada */}
          {selected && (
            <View style={loc.selectedCard}>
              {/* Mini mapa */}
              <View style={{ borderRadius: 10, overflow: 'hidden', marginBottom: SPACING.sm }}>
                <TileMap
                  latitude={parseFloat(selected.lat)}
                  longitude={parseFloat(selected.lon)}
                  height={130}
                  zoom={16}
                />
              </View>

              <View style={loc.selectedInfo}>
                <Ionicons name="location" size={16} color={COLORS.primary} />
                <Text style={loc.selectedAddr} numberOfLines={3}>{selected.display_name}</Text>
              </View>

              <TouchableOpacity style={loc.changeBtn} onPress={() => setSelected(null)}>
                <Text style={loc.changeBtnText}>Cambiar ubicación</Text>
              </TouchableOpacity>

              {/* Nombre del campo */}
              <Text style={[styles.label, { marginTop: SPACING.md }]}>Nombre del campo</Text>
              <TextInput
                style={styles.input}
                value={fieldName}
                onChangeText={setFieldName}
                placeholder="Ej: Campo Municipal Palma Norte"
                placeholderTextColor={COLORS.textMuted}
              />

              {/* Tipo de superficie */}
              <Text style={[styles.label, { marginTop: SPACING.md }]}>Tipo de superficie</Text>
              <View style={loc.surfaceRow}>
                {SURFACE_OPTIONS.map(s => (
                  <TouchableOpacity
                    key={s.key}
                    style={[loc.surfaceBtn, surface === s.key && loc.surfaceBtnActive]}
                    onPress={() => setSurface(s.key)}
                  >
                    <Text style={[loc.surfaceText, surface === s.key && loc.surfaceTextActive]}>
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Confirmar */}
              <TouchableOpacity
                style={[styles.createBtn, { marginTop: SPACING.lg }]}
                onPress={handleConfirm}
                disabled={saving}
              >
                {saving
                  ? <ActivityIndicator color="#fff" />
                  : <>
                      <Ionicons name="checkmark-circle" size={18} color="#fff" />
                      <Text style={styles.createBtnText}>Añadir este campo</Text>
                    </>
                }
              </TouchableOpacity>
            </View>
          )}

          {results.length === 0 && !searching && query.length > 0 && (
            <Text style={loc.hint}>Sin resultados. Prueba con otro nombre o dirección.</Text>
          )}
          {query.length === 0 && (
            <Text style={loc.hint}>Busca por nombre del campo, calle o barrio</Text>
          )}
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Pantalla principal ───────────────────────────────────────────────────────

export function CreateEventScreen({ navigation }: any) {
  const [format, setFormat]             = useState(FORMATS[1]);
  const [duration, setDuration]         = useState(60);
  const [fields, setFields]             = useState<any[]>([]);
  const [fieldId, setFieldId]           = useState('');
  const [title, setTitle]               = useState('');
  const [date, setDate]                 = useState(DATE_OPTIONS[1].value);
  const [time, setTime]                 = useState('19:00');
  const [pricePerPerson, setPricePerPerson] = useState('5');
  const [description, setDesc]          = useState('');
  const [saving, setSaving]             = useState(false);

  const [showDatePicker, setShowDatePicker]         = useState(false);
  const [showTimePicker, setShowTimePicker]         = useState(false);
  const [showLocationSearch, setShowLocationSearch] = useState(false);

  const loadFields = () => {
    api.get('/fields').then(({ data }) => {
      const list = Array.isArray(data) ? data : data.fields ?? [];
      setFields(list);
      if (list.length > 0 && !fieldId) setFieldId(list[0].id);
    }).catch(() => {});
  };

  useEffect(() => { loadFields(); }, []);

  useEffect(() => {
    const field = fields.find(f => f.id === fieldId);
    if (field) setTitle(`Pachanga ${format.label} - ${field.name}`);
  }, [fieldId, format, fields]);

  const totalPrice = Number(pricePerPerson) > 0 ? (Number(pricePerPerson) * format.max).toFixed(2) : '0';

  const selectedDateLabel = DATE_OPTIONS.find(o => o.value === date)?.label ?? date;
  const selectedTimeLabel = time;

  const handleNewField = async (place: { name: string; address: string; lat: number; lng: number; surface: string }) => {
    setShowLocationSearch(false);
    // Recargar la lista de campos y seleccionar el nuevo
    const { data } = await api.get('/fields');
    const list: any[] = Array.isArray(data) ? data : data.fields ?? [];
    setFields(list);
    // Buscar el recién creado por nombre y dirección
    const newField = list.find(f => f.name === place.name);
    if (newField) setFieldId(newField.id);
  };

  const handleCreate = async () => {
    if (!fieldId) return Alert.alert('Error', 'Selecciona un campo');
    if (!title.trim()) return Alert.alert('Error', 'El título no puede estar vacío');
    if (isNaN(Number(pricePerPerson)) || Number(pricePerPerson) <= 0) {
      return Alert.alert('Error', 'Precio por persona inválido');
    }

    const startISO  = `${date}T${time}:00.000Z`;
    const startDate = new Date(`${date}T${time}:00`);
    const endDate   = new Date(startDate.getTime() + duration * 60_000);

    setSaving(true);
    try {
      await api.post('/events', {
        fieldId,
        type: 'DAILY',
        title: title.trim(),
        description: description.trim() || undefined,
        date: startISO,
        startTime: startISO,
        endTime: endDate.toISOString(),
        maxPlayers: format.max,
        minPlayers: format.min,
        pricePerPerson: Math.round(Number(pricePerPerson) * 100) / 100,
      });
      Alert.alert('¡Partido creado! ⚽', `"${title}" está publicado y abierto para reservas.`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.error ?? 'No se pudo crear el partido');
    } finally {
      setSaving(false);
    }
  };

  const selectedField = fields.find(f => f.id === fieldId);

  return (
    <>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>

          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={24} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Crear Partido</Text>
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

            {/* Formato */}
            <Text style={styles.label}>Formato</Text>
            <View style={styles.formatRow}>
              {FORMATS.map(f => (
                <TouchableOpacity
                  key={f.key}
                  style={[styles.formatBtn, format.key === f.key && styles.formatBtnActive]}
                  onPress={() => { setFormat(f); setDuration(f.defaultDuration); }}
                >
                  <Text style={[styles.formatLabel, format.key === f.key && styles.formatLabelActive]}>
                    {f.label}
                  </Text>
                  <Text style={[styles.formatDesc, format.key === f.key && styles.formatDescActive]}>
                    {f.desc}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Duración */}
            <Text style={styles.label}>Duración</Text>
            <View style={styles.formatRow}>
              {DURATION_OPTIONS.map(d => (
                <TouchableOpacity
                  key={d.minutes}
                  style={[styles.formatBtn, duration === d.minutes && styles.formatBtnActive]}
                  onPress={() => setDuration(d.minutes)}
                >
                  <Text style={[styles.formatLabel, duration === d.minutes && styles.formatLabelActive]}>
                    {d.label}
                  </Text>
                  <Text style={[styles.formatDesc, duration === d.minutes && styles.formatDescActive]}>
                    {d.desc}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={15} color={COLORS.accent} />
              <Text style={styles.infoText}>
                Se cancela automáticamente si no hay {format.min} jugadores confirmados 1h antes. El dinero vuelve al monedero de cada jugador.
              </Text>
            </View>

            {/* Campo */}
            <View style={styles.sectionHeader}>
              <Text style={styles.label}>Campo</Text>
              <TouchableOpacity style={styles.addLocationBtn} onPress={() => setShowLocationSearch(true)}>
                <Ionicons name="location-outline" size={14} color={COLORS.primary} />
                <Text style={styles.addLocationText}>Añadir ubicación</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.fieldPicker}>
              {fields.length === 0 ? (
                <ActivityIndicator color={COLORS.primary} style={{ padding: SPACING.md }} />
              ) : (
                fields.map((f, idx) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[
                      styles.fieldOption,
                      f.id === fieldId && styles.fieldOptionActive,
                      idx === fields.length - 1 && { borderBottomWidth: 0 },
                    ]}
                    onPress={() => setFieldId(f.id)}
                  >
                    <Ionicons
                      name={f.id === fieldId ? 'radio-button-on' : 'radio-button-off'}
                      size={18} color={f.id === fieldId ? COLORS.primary : COLORS.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldName, f.id === fieldId && { color: COLORS.primary }]}>
                        {f.name}
                      </Text>
                      <Text style={styles.fieldAddr} numberOfLines={1}>{f.address}</Text>
                    </View>
                    {f.id === fieldId && f.latitude && (
                      <Ionicons name="map-outline" size={16} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                ))
              )}
            </View>

            {/* Mini mapa del campo seleccionado */}
            {selectedField?.latitude && selectedField?.longitude && (
              <View style={styles.fieldMapPreview}>
                <TileMap
                  latitude={selectedField.latitude}
                  longitude={selectedField.longitude}
                  height={110}
                  zoom={16}
                />
              </View>
            )}

            {/* Título */}
            <Text style={styles.label}>Título</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Nombre del partido..."
              placeholderTextColor={COLORS.textMuted}
            />

            {/* Fecha + Hora */}
            <View style={styles.dateTimeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Fecha</Text>
                <TouchableOpacity style={styles.pickerBtn} onPress={() => setShowDatePicker(true)}>
                  <Ionicons name="calendar-outline" size={18} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerBtnText} numberOfLines={1}>
                      {selectedDateLabel.split(' · ')[0]}
                    </Text>
                    {selectedDateLabel.includes(' · ') && (
                      <Text style={styles.pickerBtnSub} numberOfLines={1}>
                        {selectedDateLabel.split(' · ')[1]}
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={{ width: SPACING.sm }} />

              <View style={{ width: 106 }}>
                <Text style={styles.label}>Hora</Text>
                <TouchableOpacity style={styles.pickerBtn} onPress={() => setShowTimePicker(true)}>
                  <Ionicons name="time-outline" size={18} color={COLORS.primary} />
                  <Text style={[styles.pickerBtnText, { flex: 1 }]}>{selectedTimeLabel}</Text>
                  <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Precio */}
            <Text style={styles.label}>Precio por persona (€)</Text>
            <TextInput
              style={styles.input}
              value={pricePerPerson}
              onChangeText={setPricePerPerson}
              placeholder="5"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="decimal-pad"
            />
            {Number(pricePerPerson) > 0 && (
              <View style={styles.priceBreakdown}>
                <Ionicons name="calculator-outline" size={14} color={COLORS.primary} />
                <Text style={styles.priceBreakdownText}>
                  €{pricePerPerson} × {format.max} jugadores ={' '}
                  <Text style={{ color: COLORS.primary, fontWeight: '700' }}>
                    €{totalPrice} total
                  </Text>
                </Text>
              </View>
            )}

            {/* Descripción */}
            <Text style={styles.label}>Descripción (opcional)</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={setDesc}
              placeholder="Instrucciones, indumentaria, notas..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              numberOfLines={3}
            />

            {/* Resumen */}
            {selectedField && (
              <View style={styles.summaryBox}>
                <Text style={styles.summaryTitle}>Resumen</Text>
                <SummaryRow icon="football" text={format.label} />
                <SummaryRow icon="location" text={selectedField.name} />
                <SummaryRow icon="calendar" text={`${selectedDateLabel.split(' · ').pop()} · ${time}`} />
                <SummaryRow icon="time"     text={`${duration} min`} />
                <SummaryRow icon="people"   text={`${format.min} mín – ${format.max} máx`} />
                <SummaryRow icon="cash"     text={`€${pricePerPerson} / persona · €${totalPrice} total`} />
              </View>
            )}

            <TouchableOpacity style={styles.createBtn} onPress={handleCreate} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="add-circle" size={20} color="#fff" />
                  <Text style={styles.createBtnText}>Publicar Partido</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <PickerModal
        visible={showDatePicker}
        title="Seleccionar fecha"
        options={DATE_OPTIONS}
        selected={date}
        onSelect={setDate}
        onClose={() => setShowDatePicker(false)}
      />
      <PickerModal
        visible={showTimePicker}
        title="Seleccionar hora"
        options={TIME_OPTIONS}
        selected={time}
        onSelect={setTime}
        onClose={() => setShowTimePicker(false)}
      />
      <LocationSearchModal
        visible={showLocationSearch}
        onConfirm={handleNewField}
        onClose={() => setShowLocationSearch(false)}
      />
    </>
  );
}

function SummaryRow({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.summaryRow}>
      <Ionicons name={`${icon}-outline` as any} size={14} color={COLORS.textSecondary} />
      <Text style={styles.summaryText}>{text}</Text>
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const pm = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '70%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 12,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: COLORS.border, alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  sheetTitle: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text },
  closeBtn: { padding: 4 },
  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg, height: 52,
    borderBottomWidth: 1, borderBottomColor: COLORS.border + '55',
  },
  optionSelected: { backgroundColor: COLORS.primary + '12' },
  optionText: { fontSize: FONT.sizes.md, color: COLORS.text },
  optionTextSelected: { color: COLORS.primary, fontWeight: '700' },
});

const loc = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surfaceLight, borderRadius: 12, paddingHorizontal: SPACING.sm,
    borderWidth: 1, borderColor: COLORS.border,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: FONT.sizes.md, paddingVertical: 12 },
  searchBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12,
    paddingHorizontal: SPACING.md, paddingVertical: 12, justifyContent: 'center',
  },
  searchBtnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.sm },

  resultsList: { backgroundColor: COLORS.background, borderRadius: 12, overflow: 'hidden', marginBottom: SPACING.md },
  resultRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm,
    padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  resultName: { color: COLORS.text, fontWeight: '600', fontSize: FONT.sizes.sm },
  resultFull: { color: COLORS.textMuted, fontSize: FONT.sizes.xs, marginTop: 2 },

  selectedCard: {
    backgroundColor: COLORS.background, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.primary + '44', padding: SPACING.md,
  },
  selectedInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: SPACING.sm },
  selectedAddr: { flex: 1, color: COLORS.text, fontSize: FONT.sizes.sm, lineHeight: 18 },
  changeBtn: { alignSelf: 'flex-start', marginBottom: 4 },
  changeBtnText: { color: COLORS.primary, fontSize: FONT.sizes.xs, fontWeight: '600' },

  surfaceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  surfaceBtn: {
    paddingHorizontal: SPACING.sm, paddingVertical: 6,
    backgroundColor: COLORS.surfaceLight, borderRadius: 8,
    borderWidth: 1, borderColor: COLORS.border,
  },
  surfaceBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '18' },
  surfaceText: { color: COLORS.textSecondary, fontSize: FONT.sizes.xs, fontWeight: '600' },
  surfaceTextActive: { color: COLORS.primary },

  hint: { color: COLORS.textMuted, textAlign: 'center', paddingVertical: SPACING.lg, fontSize: FONT.sizes.sm },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.md, paddingTop: 52, paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: FONT.sizes.xl, fontWeight: '800', color: COLORS.text },
  scroll: { padding: SPACING.md, paddingBottom: 48 },

  label: {
    fontSize: FONT.sizes.sm, fontWeight: '700',
    color: COLORS.textSecondary, marginBottom: 6, marginTop: SPACING.md,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING.md, marginBottom: 6 },
  addLocationBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.primary + '18', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5,
  },
  addLocationText: { color: COLORS.primary, fontSize: FONT.sizes.xs, fontWeight: '700' },

  formatRow: { flexDirection: 'row', gap: SPACING.sm },
  formatBtn: {
    flex: 1, borderRadius: 12, padding: SPACING.sm,
    backgroundColor: COLORS.surface, alignItems: 'center',
    borderWidth: 1.5, borderColor: COLORS.border,
  },
  formatBtnActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '18' },
  formatLabel: { fontWeight: '700', fontSize: FONT.sizes.sm, color: COLORS.text },
  formatLabelActive: { color: COLORS.primary },
  formatDesc: { fontSize: FONT.sizes.xs, color: COLORS.textMuted, marginTop: 2, textAlign: 'center' },
  formatDescActive: { color: COLORS.primary + 'bb' },

  infoBox: {
    flexDirection: 'row', gap: 6, backgroundColor: COLORS.accent + '18',
    borderRadius: 10, padding: SPACING.sm, marginTop: SPACING.sm, alignItems: 'flex-start',
  },
  infoText: { flex: 1, color: COLORS.accent, fontSize: FONT.sizes.xs, lineHeight: 16 },

  fieldPicker: { backgroundColor: COLORS.surface, borderRadius: 12, overflow: 'hidden' },
  fieldOption: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  fieldOptionActive: { backgroundColor: COLORS.primary + '0d' },
  fieldName: { color: COLORS.text, fontWeight: '600', fontSize: FONT.sizes.sm },
  fieldAddr: { color: COLORS.textMuted, fontSize: FONT.sizes.xs },

  fieldMapPreview: {
    marginTop: SPACING.sm, borderRadius: 12, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border,
  },

  input: {
    backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md,
    color: COLORS.text, fontSize: FONT.sizes.md, borderWidth: 1, borderColor: COLORS.border,
  },
  multiline: { height: 80, textAlignVertical: 'top' },

  dateTimeRow: { flexDirection: 'row', alignItems: 'flex-end' },
  pickerBtn: {
    backgroundColor: COLORS.surface, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.border,
    padding: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  pickerBtnText: { color: COLORS.text, fontSize: FONT.sizes.sm, fontWeight: '700', flex: 1 },
  pickerBtnSub: { color: COLORS.textSecondary, fontSize: 10 },

  priceBreakdown: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.primary + '18', borderRadius: 8, padding: SPACING.sm, marginTop: 6,
  },
  priceBreakdownText: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, flex: 1 },

  summaryBox: {
    backgroundColor: COLORS.surface, borderRadius: 12, padding: SPACING.md,
    marginTop: SPACING.lg, borderWidth: 1, borderColor: COLORS.border,
  },
  summaryTitle: { fontWeight: '700', color: COLORS.text, fontSize: FONT.sizes.md, marginBottom: SPACING.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  summaryText: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm },

  createBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    marginTop: SPACING.lg,
  },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: FONT.sizes.md },
});
