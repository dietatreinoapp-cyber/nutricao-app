import type { ReactNode } from "react";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";

/** Carrossel horizontal (arrastar no celular, setas discretas) para opções de lanche/substituição do paciente. */
export function OptionsCarousel({ items }: { items: ReactNode[] }) {
  if (items.length <= 1) return <>{items}</>;
  return (
    <Carousel opts={{ align: "start" }} className="w-full">
      <CarouselContent className="-ml-2">
        {items.map((it, i) => <CarouselItem key={i} className="basis-[88%] pl-2">{it}</CarouselItem>)}
      </CarouselContent>
      <CarouselPrevious className="left-1 top-4 h-7 w-7 translate-y-0 opacity-80 disabled:opacity-0" />
      <CarouselNext className="right-1 top-4 h-7 w-7 translate-y-0 opacity-80 disabled:opacity-0" />
      <p className="mt-1 text-center text-[11px] text-muted-foreground">{items.length} opções · deslize para o lado</p>
    </Carousel>
  );
}
