import { render } from 'preact'
import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import { App } from './App'

render(<App />, document.getElementById('app')!)
