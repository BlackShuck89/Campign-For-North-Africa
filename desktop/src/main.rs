#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{io::{BufRead,BufReader},sync::Mutex,thread};
use tauri::{Manager,WebviewUrl,WebviewWindowBuilder,menu::{Menu,MenuItem},tray::TrayIconBuilder};
use campaign_desk::Runtime;

fn main(){
    let app=tauri::Builder::default()
        .setup(|app|{
            let mut runtime=Runtime::start(&["--gui".to_string()],true)?;
            let mut output=BufReader::new(runtime.child.stdout.take().unwrap()).lines();
            let address=output.by_ref().filter_map(Result::ok)
                .find(|line|line.starts_with("http://127.0.0.1:"))
                .ok_or("The local launcher exited before startup")?;
            app.manage(Mutex::new(Some(runtime)));
            let url=tauri::Url::parse(&address)?;
            let origin=url.origin();
            let panel=WebviewWindowBuilder::new(app,"host",WebviewUrl::External(url))
                .title("Campaign Desk · Host and join").inner_size(820.,860.)
                .min_inner_size(480.,530.)
                .on_navigation(move |uri|uri.origin()==origin)
                .build()?;
            let show=MenuItem::with_id(app,"show","Show Campaign Desk",true,None::<&str>)?;
            let quit=MenuItem::with_id(app,"quit","Quit and stop hosting",true,None::<&str>)?;
            let menu=Menu::with_items(app,&[&show,&quit])?;
            let tray=TrayIconBuilder::new().icon(app.default_window_icon().unwrap().clone())
                .tooltip("Campaign Desk").menu(&menu)
                .on_menu_event(|app,event|match event.id.as_ref(){
                    "show"=>if let Some(w)=app.get_webview_window("host"){
                        let _=w.show();let _=w.unminimize();let _=w.set_focus();
                    },
                    "quit"=>app.exit(0),
                    _=>()
                }).build(app);
            let handle=app.handle().clone();
            let has_tray=tray.is_ok();
            panel.on_window_event(move|event|{
                if let tauri::WindowEvent::CloseRequested{api,..}=event{
                    if has_tray{
                        api.prevent_close();
                        if let Some(w)=handle.get_webview_window("host"){let _=w.hide();}
                    }else{handle.exit(0)}
                }
            });
            let handle=app.handle().clone();
            thread::spawn(move||{
                let mut count=0;
                for line in output.map_while(Result::ok){
                    if line=="EXIT"{break}
                    let Some(target)=line.strip_prefix("PLAY ") else {continue};
                    let Ok(url)=tauri::Url::parse(target) else {continue};
                    if !matches!(url.scheme(),"https"|"http"){continue}
                    let origin=url.origin();
                    count+=1;
                    let result=WebviewWindowBuilder::new(&handle,format!("game-{count}"),WebviewUrl::External(url))
                        .title("Campaign Desk · North Africa").inner_size(1280.,880.)
                        .disable_drag_drop_handler()
                        .on_navigation(move|uri|uri.origin()==origin)
                        .build();
                    if let Err(e)=result{eprintln!("Cannot open game: {e}")}
                }
                handle.exit(0);
            });
            Ok(())
        })
        .build(tauri::generate_context!()).expect("Could not start Campaign Desk");
    app.run(|app,event|if let tauri::RunEvent::Exit=event{
        if let Some(runtime)=app.try_state::<Mutex<Option<Runtime>>>(){
            drop(runtime.lock().unwrap().take());
        }
    });
}
