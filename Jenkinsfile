
pipeline {
    agent any

    tools {
        nodejs 'NodeJS-22'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                bat 'npm ci'
            }
        }

        stage('Test') {
            steps {
                bat 'npm test'
            }
        }

        stage('Build') {
            steps {
                bat 'docker build -t clouddeploy:latest .'
            }
        }

        stage('Deploy') {
            steps {
                bat '''
                    docker rm -f clouddeploy-jenkins 2>NUL
                    docker run -d --name clouddeploy-jenkins -p 3001:3000 clouddeploy:latest
                '''
            }
        }
    }
}
