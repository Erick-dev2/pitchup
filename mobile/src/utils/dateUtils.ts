import { format, formatRelative } from 'date-fns';
import { es } from 'date-fns/locale';

export function formatEventDate(dateStr: string): string {
  return format(new Date(dateStr), "EEE d MMM · HH:mm'h'", { locale: es });
}

export function formatRelativeDate(dateStr: string): string {
  return formatRelative(new Date(dateStr), new Date(), { locale: es });
}

export function formatShortDate(dateStr: string): string {
  return format(new Date(dateStr), 'dd/MM/yyyy');
}
