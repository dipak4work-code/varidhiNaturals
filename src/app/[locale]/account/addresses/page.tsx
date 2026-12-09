import { setRequestLocale } from 'next-intl/server';
import { displayMobile, GST_STATES } from '@/lib/india';
import { getActor } from '@/server/auth';
import { listAddresses } from '@/server/services/address.service';
import { AddressManager } from '../AccountClient';

export default async function AddressesPage({ params }: PageProps<'/[locale]/account/addresses'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const rows = await listAddresses(await getActor());
  const states = Object.entries(GST_STATES).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <AddressManager
      states={states}
      addresses={rows.map((a) => ({ id: a.id, name: a.name, phone: displayMobile(a.phone), line1: a.line1, line2: a.line2, landmark: a.landmark, pincode: a.pincode, city: a.city, state: a.state, stateCode: a.stateCode, isDefault: a.isDefault }))}
    />
  );
}
