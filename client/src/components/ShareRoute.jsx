import {useEffect} from 'react';
import {useNavigate,useLocation} from 'react-router-dom';
import {android,share} from '../nativeShare';
export default function ShareRoute(){
  const navigate=useNavigate();const {search,pathname}=useLocation();
  useEffect(()=>{
    if(!android)return;
    let live=true;
    const open=async()=>{const {id}=await share.peek({});if(live&&id&&(pathname!=='/upload'||new URLSearchParams(search).get('share')!==id))navigate('/upload?share='+id,{replace:true});};
    const listener=share.addListener('pending',open);
    open();
    return ()=>{live=false;listener.then(l=>l.remove());};
  },[navigate,pathname,search]);
  return null;
}
