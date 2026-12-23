import { loadAllAreaBundles } from '@/lib/data-loader';
import { SafeCrossClient } from './components/SafeCrossClient';

export default function HomePage() {
  const bundles = loadAllAreaBundles();
  return <SafeCrossClient bundles={bundles} />;
}
