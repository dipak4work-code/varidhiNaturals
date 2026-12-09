import 'server-only';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { amountInWords, formatAmount } from '@/lib/money';

/**
 * Tax invoice layout (A4). Pure: takes fully computed data, does no I/O.
 * Built-in Helvetica has no ₹ glyph, so amounts are printed as "Rs." / plain numbers.
 */
export interface InvoiceLine {
  description: string;
  hsn: string;
  qty: number;
  grossPaise: number; // GST-inclusive before discount
  discountPaise: number;
  taxablePaise: number;
  gstRate: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number; // gross − discount
}

export interface InvoiceData {
  invoiceNumber: string;
  invoiceDate: string; // dd-mm-yyyy (IST)
  orderNumber: string;
  orderDate: string;
  paymentLabel: string;
  seller: { legalName: string; brandName: string; addressLines: string[]; gstin: string; fssai: string; stateLine: string; care: string };
  buyer: { name: string; phone: string; lines: string[]; stateLine: string };
  placeOfSupply: string;
  isInterState: boolean;
  lines: InvoiceLine[];
  totals: { taxablePaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number; discountPaise: number; grandTotalPaise: number };
  statusMark: string | null; // e.g. "CANCELLED"
  notes: string[];
}

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: 'Helvetica', color: '#2B2416' },
  row: { flexDirection: 'row' },
  h1: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: '#1F4D0B' },
  bold: { fontFamily: 'Helvetica-Bold' },
  muted: { color: '#6B5A45' },
  box: { borderWidth: 1, borderColor: '#D9CBB8', padding: 8 },
  fssai: { marginTop: 6, padding: 6, backgroundColor: '#F7EFE8', borderWidth: 1, borderColor: '#1F4D0B', fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#1F4D0B' },
  th: { fontFamily: 'Helvetica-Bold', backgroundColor: '#F7EFE8', paddingVertical: 4, paddingHorizontal: 3, borderBottomWidth: 1, borderColor: '#D9CBB8' },
  td: { paddingVertical: 4, paddingHorizontal: 3, borderBottomWidth: 0.5, borderColor: '#E8DCCB' },
  right: { textAlign: 'right' },
  mark: { position: 'absolute', top: 340, left: 120, fontSize: 60, color: '#B00020', opacity: 0.18, transform: 'rotate(-25deg)', fontFamily: 'Helvetica-Bold' },
});

function columns(inter: boolean) {
  return inter
    ? [
        { key: 'sn', label: '#', w: 4 }, { key: 'desc', label: 'Item', w: 30 }, { key: 'hsn', label: 'HSN/SAC', w: 9 },
        { key: 'qty', label: 'Qty', w: 5 }, { key: 'gross', label: 'Amount', w: 10 }, { key: 'disc', label: 'Discount', w: 9 },
        { key: 'taxable', label: 'Taxable', w: 10 }, { key: 'rate', label: 'GST %', w: 6 }, { key: 'igst', label: 'IGST', w: 8 },
        { key: 'total', label: 'Total', w: 9 },
      ]
    : [
        { key: 'sn', label: '#', w: 4 }, { key: 'desc', label: 'Item', w: 26 }, { key: 'hsn', label: 'HSN/SAC', w: 9 },
        { key: 'qty', label: 'Qty', w: 5 }, { key: 'gross', label: 'Amount', w: 9 }, { key: 'disc', label: 'Discount', w: 8 },
        { key: 'taxable', label: 'Taxable', w: 9 }, { key: 'rate', label: 'GST %', w: 5 }, { key: 'cgst', label: 'CGST', w: 8 },
        { key: 'sgst', label: 'SGST', w: 8 }, { key: 'total', label: 'Total', w: 9 },
      ];
}

function cell(key: string, l: InvoiceLine, i: number): string {
  switch (key) {
    case 'sn': return String(i + 1);
    case 'desc': return l.description;
    case 'hsn': return l.hsn;
    case 'qty': return String(l.qty);
    case 'gross': return formatAmount(l.grossPaise);
    case 'disc': return l.discountPaise ? formatAmount(l.discountPaise) : '-';
    case 'taxable': return formatAmount(l.taxablePaise);
    case 'rate': return `${l.gstRate}%`;
    case 'cgst': return formatAmount(l.cgstPaise);
    case 'sgst': return formatAmount(l.sgstPaise);
    case 'igst': return formatAmount(l.igstPaise);
    case 'total': return formatAmount(l.totalPaise);
    default: return '';
  }
}

export function InvoiceDocument({ d }: { d: InvoiceData }) {
  const cols = columns(d.isInterState);
  const numeric = new Set(['qty', 'gross', 'disc', 'taxable', 'rate', 'cgst', 'sgst', 'igst', 'total']);
  return (
    <Document title={`Invoice ${d.invoiceNumber}`} author={d.seller.legalName}>
      <Page size="A4" style={s.page}>
        {d.statusMark ? <Text style={s.mark} fixed>{d.statusMark}</Text> : null}
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
          <View style={{ width: '58%' }}>
            <Text style={s.h1}>{d.seller.brandName}</Text>
            <Text style={s.bold}>{d.seller.legalName}</Text>
            {d.seller.addressLines.map((l) => <Text key={l}>{l}</Text>)}
            <Text>{d.seller.stateLine}</Text>
            <Text>GSTIN: <Text style={s.bold}>{d.seller.gstin}</Text></Text>
            <Text>{d.seller.care}</Text>
            <Text style={s.fssai}>FSSAI Lic. No. {d.seller.fssai}</Text>
          </View>
          <View style={{ width: '38%', alignItems: 'flex-end' }}>
            <Text style={[s.h1, { color: '#2B2416' }]}>TAX INVOICE</Text>
            <Text>Invoice No: <Text style={s.bold}>{d.invoiceNumber}</Text></Text>
            <Text>Invoice Date: {d.invoiceDate}</Text>
            <Text>Order No: {d.orderNumber}</Text>
            <Text>Order Date: {d.orderDate}</Text>
            <Text>Payment: {d.paymentLabel}</Text>
            <Text>Place of supply: {d.placeOfSupply}</Text>
            <Text style={s.muted}>Reverse charge: No</Text>
          </View>
        </View>

        <View style={[s.box, { marginBottom: 10 }]}>
          <Text style={[s.bold, { marginBottom: 2 }]}>Bill to / Ship to</Text>
          <Text style={s.bold}>{d.buyer.name}</Text>
          {d.buyer.lines.map((l) => <Text key={l}>{l}</Text>)}
          <Text>{d.buyer.stateLine}</Text>
          <Text>Phone: {d.buyer.phone}</Text>
        </View>

        <View style={s.row}>
          {cols.map((c) => (
            <Text key={c.key} style={[s.th, { width: `${c.w}%` }, numeric.has(c.key) ? s.right : {}]}>{c.label}</Text>
          ))}
        </View>
        {d.lines.map((l, i) => (
          <View key={i} style={s.row} wrap={false}>
            {cols.map((c) => (
              <Text key={c.key} style={[s.td, { width: `${c.w}%` }, numeric.has(c.key) ? s.right : {}]}>{cell(c.key, l, i)}</Text>
            ))}
          </View>
        ))}

        <View style={[s.row, { justifyContent: 'flex-end', marginTop: 8 }]}>
          <View style={{ width: '45%' }}>
            {(
              [
                ['Total taxable value', d.totals.taxablePaise],
                ...(d.isInterState
                  ? [['IGST', d.totals.igstPaise]]
                  : [['CGST', d.totals.cgstPaise], ['SGST', d.totals.sgstPaise]]),
                ...(d.totals.discountPaise ? [['Coupon discount (included above)', d.totals.discountPaise]] : []),
              ] as Array<[string, number]>
            ).map(([label, v]) => (
              <View key={label} style={[s.row, { justifyContent: 'space-between', paddingVertical: 2 }]}>
                <Text>{label}</Text>
                <Text>{formatAmount(v)}</Text>
              </View>
            ))}
            <View style={[s.row, { justifyContent: 'space-between', paddingVertical: 4, borderTopWidth: 1, borderColor: '#2B2416', marginTop: 2 }]}>
              <Text style={s.bold}>Invoice total (Rs.)</Text>
              <Text style={s.bold}>{formatAmount(d.totals.grandTotalPaise)}</Text>
            </View>
          </View>
        </View>
        <Text style={{ marginTop: 4 }}>Amount in words: {amountInWords(d.totals.grandTotalPaise)}</Text>

        <View style={{ marginTop: 14 }}>
          {d.notes.map((n) => <Text key={n} style={s.muted}>{n}</Text>)}
        </View>
        <Text style={[s.muted, { position: 'absolute', bottom: 20, left: 28, right: 28, textAlign: 'center' }]} fixed>
          This is a computer-generated invoice and does not require a signature. · {d.seller.legalName} · FSSAI Lic. No. {d.seller.fssai}
        </Text>
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(d: InvoiceData): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(<InvoiceDocument d={d} />));
}
