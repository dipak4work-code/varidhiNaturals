import { notFound } from 'next/navigation';

/** Catch-all so unknown localised URLs render the localised not-found page. */
export default function CatchAll() {
  notFound();
}
