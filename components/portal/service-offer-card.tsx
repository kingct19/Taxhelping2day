import { Button } from "@/components/ui/button";

export function ServiceOfferCard({
  title,
  detail,
  imageSrc,
  imageAlt,
  price,
  added = false,
  onAdd,
}: {
  title: string;
  detail: string;
  imageSrc: string;
  imageAlt: string;
  price: string;
  added?: boolean;
  onAdd?: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border bg-card">
      <img src={imageSrc} alt={imageAlt} className="aspect-[16/10] w-full object-cover" />
      <div className="grid gap-3 p-4">
        <div className="grid gap-1">
          <h3 className="font-serif text-xl">{title}</h3>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
        <p className="text-sm">{price}</p>
        {onAdd ? (
          <Button type="button" onClick={onAdd}>
            {added ? "Added" : "Add"}
          </Button>
        ) : null}
      </div>
    </article>
  );
}
