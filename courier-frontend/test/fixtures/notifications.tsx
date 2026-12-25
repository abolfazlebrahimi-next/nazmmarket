import React from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource-variable/vazirmatn';
import '../../src/style.css';
import '../../src/redesign.css';
import '../../src/workspace.css';
import '../../src/mapWorkspace.css';
import NotificationFixture from '../../../shared/test/NotificationFixture';
createRoot(document.getElementById('root')!).render(<NotificationFixture/>);
