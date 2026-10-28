import { Directive, ElementRef, afterNextRender, inject } from "@angular/core";
@Directive({
    selector: '[appAutofocus]',
})
export class Autofocus{
    private el = inject<ElementRef<HTMLInputElement>>(ElementRef);

    constructor(){
        afterNextRender(()=>{
            this.el.nativeElement.focus();
            this.el.nativeElement.select()
        })
    }
}