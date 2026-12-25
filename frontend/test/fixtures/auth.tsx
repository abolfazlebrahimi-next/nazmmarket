import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import AuthPage from '../../src/pages/Auth';
createRoot(document.getElementById('root')!).render(<AuthPage onAuth={()=>{document.body.dataset.authenticated='true';}}/>);
