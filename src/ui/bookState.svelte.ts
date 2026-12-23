// Whether this page runs inside Owlbear, and as the GM (set once by App on start).
let inside = false;
let gm = false;
export const setInOwlbear = (v: boolean, isGM = false) => { inside = v; gm = isGM; };
export const inOwlbear = () => inside;
export const amGM = () => gm;
