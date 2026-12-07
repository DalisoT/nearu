import { formatPrice } from "../../lib/price";

interface Props {
  min: number | null;
  max: number | null;
  unit: string | null;
}

export function PriceTag({ min, max, unit }: Props) {
  return <p className="price-tag">{formatPrice(min, max, unit)}</p>;
}
