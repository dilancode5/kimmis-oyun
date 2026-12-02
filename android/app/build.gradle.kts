import javax.inject.Inject

plugins {
    id("com.android.application")
}

android {
    namespace = "com.kimmis.oyun"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.kimmis.oyun"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

}

// Oyunun web dosyaları projenin kökündeki "www" klasöründen gelir (iOS ile ortak)
// ve her derlemede uygulamanın assets/www klasörüne kopyalanır.
abstract class CopyWebTask : DefaultTask() {
    @get:InputDirectory abstract val webDir: DirectoryProperty
    @get:OutputDirectory abstract val outputDir: DirectoryProperty
    @get:Inject abstract val fs: FileSystemOperations

    @TaskAction
    fun run() {
        fs.sync {
            from(webDir) {
                // Mağaza uygulamasında ünlü fotoğrafları kullanılmaz (web sitesinde kalır)
                exclude("foto/**")
            }
            into(outputDir.dir("www"))
        }
    }
}

val copyWeb = tasks.register<CopyWebTask>("copyWeb") {
    webDir.set(rootProject.layout.projectDirectory.dir("../www"))
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyWeb, CopyWebTask::outputDir)
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
