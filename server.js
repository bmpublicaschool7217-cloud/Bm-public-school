require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA = path.join(ROOT, "data");
const UPLOADS = path.join(ROOT, "uploads");
const GALLERY = path.join(UPLOADS, "gallery");
const ADMISSIONS = path.join(UPLOADS, "admissions");
[DATA, UPLOADS, GALLERY, ADMISSIONS].forEach(p => fs.mkdirSync(p, {recursive:true}));

if (!process.env.SESSION_SECRET || !process.env.ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD === "ChangeThisToA-Strong-Unique-Password") {
  console.error("Set SESSION_SECRET and a strong ADMIN_PASSWORD in .env before starting.");
  process.exit(1);
}

const db = new Database(path.join(DATA, "school.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS admissions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, student_name TEXT NOT NULL, father_name TEXT NOT NULL,
 mother_name TEXT, dob TEXT, phone TEXT NOT NULL, guardian_phone TEXT, address TEXT NOT NULL,
 class_name TEXT NOT NULL, previous_school TEXT, photo TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS gallery (
 id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, caption TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
const getSetting = db.prepare("SELECT value FROM settings WHERE key=?");
if (!getSetting.get("admin_hash")) {
  db.prepare("INSERT INTO settings(key,value) VALUES('admin_hash',?)").run(bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12));
}
if (!getSetting.get("admin_user")) {
  db.prepare("INSERT INTO settings(key,value) VALUES('admin_user',?)").run(process.env.ADMIN_USERNAME || "schooladmin");
}

app.use(helmet({contentSecurityPolicy:{directives:{
  defaultSrc:["'self'"], styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],
  fontSrc:["'self'","https://fonts.gstatic.com"], imgSrc:["'self'","data:"],
  scriptSrc:["'self'"], objectSrc:["'none'"], upgradeInsecureRequests:[]
}}}));
app.use(express.urlencoded({extended:false, limit:"30kb"}));
app.use(express.json({limit:"30kb"}));
app.use(session({
  store: new SQLiteStore({db:"sessions.sqlite", dir:DATA}),
  secret: process.env.SESSION_SECRET, resave:false, saveUninitialized:false,
  cookie:{httpOnly:true, sameSite:"strict", secure:process.env.NODE_ENV==="production", maxAge: 2*60*60*1000}
}));
app.use("/uploads/gallery", express.static(GALLERY));
app.use(express.static(path.join(ROOT,"public")));

const imageFilter = (req,file,cb) => {
  const ok = ["image/jpeg","image/png","image/webp"].includes(file.mimetype);
  cb(ok ? null : new Error("Only JPG, PNG or WEBP images are allowed."), ok);
};
function storageFor(dir) {
 return multer.diskStorage({destination:(req,file,cb)=>cb(null,dir),
  filename:(req,file,cb)=>cb(null,crypto.randomBytes(16).toString("hex")+path.extname(file.originalname).toLowerCase())});
}
const admissionUpload = multer({storage:storageFor(ADMISSIONS), fileFilter:imageFilter, limits:{fileSize:3*1024*1024}});
const galleryUpload = multer({storage:storageFor(GALLERY), fileFilter:imageFilter, limits:{fileSize:5*1024*1024}});
const requireAdmin = (req,res,next)=>req.session.admin ? next() : res.status(401).json({error:"Please log in first."});

app.get("/api/gallery",(req,res)=>{
 const rows=db.prepare("SELECT id,filename,caption,created_at FROM gallery ORDER BY id DESC").all();
 res.json(rows.map(x=>({...x,url:"/uploads/gallery/"+x.filename})));
});
app.post("/api/admissions", admissionUpload.single("student_photo"), (req,res)=>{
 const b=req.body;
 const required=["student_name","father_name","phone","address","class_name"];
 if(required.some(k=>!String(b[k]||"").trim())) {
   if(req.file) fs.unlinkSync(req.file.path);
   return res.status(400).json({error:"Please fill all required fields."});
 }
 if(!/^[0-9+\-\s]{8,18}$/.test(b.phone) || (b.guardian_phone && !/^[0-9+\-\s]{8,18}$/.test(b.guardian_phone))) {
   if(req.file) fs.unlinkSync(req.file.path);
   return res.status(400).json({error:"Please enter a valid phone number."});
 }
 const result=db.prepare(`INSERT INTO admissions
 (student_name,father_name,mother_name,dob,phone,guardian_phone,address,class_name,previous_school,photo)
 VALUES (@student_name,@father_name,@mother_name,@dob,@phone,@guardian_phone,@address,@class_name,@previous_school,@photo)`)
 .run({...b, photo:req.file ? req.file.filename : null});
 res.json({ok:true,id:result.lastInsertRowid});
});
app.post("/api/admin/login",(req,res)=>{
 const user=getSetting.get("admin_user")?.value;
 const hash=getSetting.get("admin_hash")?.value;
 if(req.body.username!==user || !bcrypt.compareSync(req.body.password||"",hash))
   return res.status(401).json({error:"Incorrect username or password."});
 req.session.regenerate(err=>{
  if(err) return res.status(500).json({error:"Could not start session."});
  req.session.admin=true; res.json({ok:true});
 });
});
app.post("/api/admin/logout",requireAdmin,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/admin/me",(req,res)=>res.json({loggedIn:!!req.session.admin}));
app.get("/api/admin/admissions",requireAdmin,(req,res)=>{
 const rows=db.prepare("SELECT * FROM admissions ORDER BY id DESC").all();
 res.json(rows.map(r=>({...r,photo_url:r.photo?"/api/admin/admissions/"+r.id+"/photo":null})));
});
app.get("/api/admin/admissions/:id/photo",requireAdmin,(req,res)=>{
 const row=db.prepare("SELECT photo FROM admissions WHERE id=?").get(req.params.id);
 if(!row?.photo) return res.sendStatus(404);
 res.sendFile(path.join(ADMISSIONS,row.photo));
});
app.delete("/api/admin/admissions/:id",requireAdmin,(req,res)=>{
 const row=db.prepare("SELECT photo FROM admissions WHERE id=?").get(req.params.id);
 if(row?.photo) fs.rmSync(path.join(ADMISSIONS,row.photo),{force:true});
 db.prepare("DELETE FROM admissions WHERE id=?").run(req.params.id); res.json({ok:true});
});
app.post("/api/admin/gallery",requireAdmin,galleryUpload.single("photo"),(req,res)=>{
 if(!req.file) return res.status(400).json({error:"Choose an image."});
 const info=db.prepare("INSERT INTO gallery(filename,caption) VALUES(?,?)").run(req.file.filename,String(req.body.caption||"").slice(0,120));
 res.json({ok:true,id:info.lastInsertRowid});
});
app.delete("/api/admin/gallery/:id",requireAdmin,(req,res)=>{
 const row=db.prepare("SELECT filename FROM gallery WHERE id=?").get(req.params.id);
 if(row) fs.rmSync(path.join(GALLERY,row.filename),{force:true});
 db.prepare("DELETE FROM gallery WHERE id=?").run(req.params.id); res.json({ok:true});
});
app.post("/api/admin/password",requireAdmin,(req,res)=>{
 const {current_password,new_password}=req.body;
 const hash=getSetting.get("admin_hash").value;
 if(!bcrypt.compareSync(current_password||"",hash)) return res.status(401).json({error:"Current password is incorrect."});
 if(!new_password || new_password.length<12) return res.status(400).json({error:"New password must be at least 12 characters."});
 db.prepare("UPDATE settings SET value=? WHERE key='admin_hash'").run(bcrypt.hashSync(new_password,12));
 res.json({ok:true});
});
app.use((err,req,res,next)=>{
 console.error(err.message);
 res.status(400).json({error:err.message || "Request failed."});
});
app.listen(PORT,()=>console.log(`B.M Public School website running on port ${PORT}`));
