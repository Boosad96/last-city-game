export const shareData=()=>new URL(location.href).searchParams.get('challenge');
export async function share(text, data) {
  const url=new URL(location.href);
  if(data)url.searchParams.set('challenge',data);
  await navigator.clipboard.writeText(text+'\n'+url.href);
}
