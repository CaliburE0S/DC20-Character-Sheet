// Whether this page runs inside Owlbear (set once by App on start).
let inside = false;
export const setInOwlbear = (v: boolean) => { inside = v; };
export const inOwlbear = () => inside;
