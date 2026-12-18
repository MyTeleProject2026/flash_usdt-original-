import manifest from "../archive/analysisManifest.json";
export function useAutoCapabilities(){
  const hasToken=typeof localStorage!=="undefined"&&Boolean(localStorage.getItem("token"));
  const canCall=(ep,auth=false)=>{const c=manifest.capabilities?.[ep];return{allowed:(c?c.reachable&&c.status!==404:true)&&(!auth||hasToken),hasToken,status:c?.status??0,allow:c?.allow||""};
  };
  return{manifest,canCall};
}
